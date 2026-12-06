/**
 * CA Event Centre 2.0 — Browser & Node ES-Module Backend Bridge (Zero-Drift Facade)
 *
 * Wraps the formally verified rules.json + engine.js and hydrates directly from window.CA_DATA.
 * Exposes `window.CABackend` (in browser) and named exports `createBackendBridge`, `bootBackend`.
 * Zero external dependencies, zero bundler required.
 */

import {
  createInitialState,
  dispatch,
  tickClock,
  evaluateProactiveGates,
  getDebriefAccess as engineGetDebriefAccess,
  getScopedRosterView,
  suggestFairRotation,
  selectCoreCandidates,
  computeCoreStatus,
  compileTeleprompterScript,
  getCarryoverNotesForEvent,
  computeAnnualKPIs,
  getCredentialPermissions as engineGetCredentialPermissions,
  getEligibleRollCallDelegates as engineGetEligibleRollCallDelegates,
  makeSlotKey,
  makeGateKey,
  resolveActorRole
} from './engine.js';

const MIN_MS = 60 * 1000;
const HOUR_MS = 60 * MIN_MS;
const DAY_MS = 24 * HOUR_MS;

function parseHkIso(dateIso, hhmm) {
  const cleanTime = String(hhmm || '08:00').trim().slice(0, 5);
  const parsed = Date.parse(`${dateIso}T${cleanTime}:00+08:00`);
  return Number.isNaN(parsed) ? Date.parse('2026-11-23T08:00:00+08:00') : parsed;
}

function parseTimeRange(dateIso, timeRangeStr, fallbackStart = '08:00', fallbackEnd = '09:30') {
  const m = String(timeRangeStr || '').match(/(\d{2}:\d{2})\s*[–\-]\s*(\d{2}:\d{2})/);
  const startStr = m ? m[1] : fallbackStart;
  const endStr = m ? m[2] : fallbackEnd;
  const startTs = parseHkIso(dateIso, startStr);
  let endTs = parseHkIso(dateIso, endStr);
  if (endTs <= startTs) endTs = startTs + 60 * MIN_MS;
  return { startTs, endTs, startStr, endStr };
}

function mapLegacyAttendanceStatus(rawStatus, isPastEvent) {
  if (rawStatus === 'off') return 'LEAVE_EXCUSED';
  if (rawStatus === 'absent') return 'ABSENT_UNEXCUSED';
  if (!isPastEvent) return 'UNMARKED';
  if (rawStatus === 'covering') return 'COVERING';
  if (rawStatus === 'attended') return 'ATTENDED';
  return 'UNMARKED';
}

function stripRankParenthetical(roleText) {
  return String(roleText || '')
    .replace(/（[^）]*(?:隊長|副隊長)[^）]*）/g, '')
    .replace(/^(?:正隊長|副隊長)\s*\/\s*/g, '')
    .trim() || '當值';
}

function buildSessionsAndSlotsFromRawEvent(rawEv, baseState, rules, options = {}) {
  const { preserveRecordedAttendance = Boolean(rawEv.isPast) } = options;
  const sessions = {};
  const attendanceSlots = {};
  const scheduledTeamIds = new Set();

  const registerSlot = ({
    sessionId,
    memberId,
    teamId,
    zoneId = null,
    dutyLabel = '當值',
    isPoolSlot = false,
    isCorePost = false,
    onDuty = true,
    rawStatus = 'unmarked'
  }) => {
    const member = baseState.members[memberId];
    if (!member) return;
    const canonicalTeamId =
      teamId && baseState.teams[teamId] ? teamId : member.teamId;
    if (canonicalTeamId && baseState.teams[canonicalTeamId]) {
      scheduledTeamIds.add(canonicalTeamId);
    }
    const slotKey = makeSlotKey(sessionId, memberId);
    const slotRole =
      rawEv.leadId === memberId || member.isChair
        ? 'EVENT_LEAD'
        : member.isCoLead
          ? 'CO_LEAD'
          : 'MEMBER';

    attendanceSlots[slotKey] = {
      slotKey,
      eventId: rawEv.id,
      sessionId,
      memberId,
      teamId: canonicalTeamId,
      zoneId,
      slotRole,
      dutyLabel: stripRankParenthetical(dutyLabel),
      isPoolSlot,
      isCorePost,
      onDuty: Boolean(onDuty),
      status: mapLegacyAttendanceStatus(rawStatus, preserveRecordedAttendance),
      leaveCategory: rawStatus === 'off' ? 'SICK' : null,
      leaveNoticeLeadHours: rawStatus === 'off' ? 12 : null,
      markedBy: null,
      markedAt: null,
      lastReason: ''
    };
  };

  if (Array.isArray(rawEv.dayShifts) && rawEv.dayShifts.length > 0) {
    // Multi-day Info Day sessions
    const baseDate = rawEv.dateIso || '2026-11-20';
    const nextDayDate = new Date(Date.parse(`${baseDate}T00:00:00+08:00`) + DAY_MS)
      .toISOString()
      .slice(0, 10);

    for (const ds of rawEv.dayShifts) {
      const isSecondDay = ds.id.startsWith('sat');
      const dIso = isSecondDay ? nextDayDate : baseDate;
      const defaultStart = ds.id.endsWith('pm') ? '12:45' : '08:00';
      const defaultEnd = ds.id.endsWith('pm') ? '15:30' : '12:30';
      const { startTs, endTs } = parseTimeRange(dIso, ds.zones?.[0]?.time, defaultStart, defaultEnd);

      const zones = {};
      for (const z of ds.zones || []) {
        zones[z.id] = {
          id: z.id,
          title: z.title,
          venue: z.venue || rawEv.venue,
          contactId: z.contactId || rawEv.leadId,
          target: z.target || 6,
          authority: [...(z.authority || [])],
          isPool: true,
          claimedMemberIds: [...(z.claimedIds || [])]
        };
        for (const mid of z.claimedIds || []) {
          registerSlot({
            sessionId: ds.id,
            memberId: mid,
            zoneId: z.id,
            dutyLabel: z.title,
            isPoolSlot: true,
            onDuty: true,
            rawStatus: preserveRecordedAttendance ? 'attended' : 'unmarked'
          });
        }
      }

      sessions[ds.id] = {
        id: ds.id,
        label: ds.label,
        summary: ds.summary || '',
        assemblyTs: startTs,
        startTs,
        endTs,
        zones
      };

      // Include Event Lead slot for each session
      if (rawEv.leadId) {
        registerSlot({
          sessionId: ds.id,
          memberId: rawEv.leadId,
          teamId: '主席',
          dutyLabel: 'Event Lead',
          onDuty: true,
          rawStatus: preserveRecordedAttendance ? 'attended' : 'unmarked'
        });
      }
    }
  } else {
    // Single-session Standard or single-day Special (e.g. Math Comp)
    const { startTs, endTs } = parseTimeRange(rawEv.dateIso, rawEv.timeRange, rawEv.assembly || '07:45', '08:15');
    const assemblyTs = parseHkIso(rawEv.dateIso, rawEv.assembly || '07:45');
    const zones = {};

    for (const ps of rawEv.poolShifts || []) {
      zones[ps.id] = {
        id: ps.id,
        title: ps.title,
        venue: ps.venue || rawEv.venue,
        contactId: ps.contactId || rawEv.leadId,
        target: ps.target || 8,
        authority: [...(ps.authority || [])],
        isPool: true,
        claimedMemberIds: [...(ps.claimedIds || [])]
      };
      for (const mid of ps.claimedIds || []) {
        registerSlot({
          sessionId: 'main',
          memberId: mid,
          zoneId: ps.id,
          dutyLabel: ps.title,
          isPoolSlot: true,
          onDuty: true,
          rawStatus: preserveRecordedAttendance ? 'attended' : 'unmarked'
        });
      }
    }

    sessions.main = {
      id: 'main',
      label: rawEv.name,
      summary: rawEv.timeRange || '',
      assemblyTs,
      startTs: Math.min(assemblyTs, startTs),
      endTs,
      zones
    };

    for (const cp of rawEv.corePosts || []) {
      registerSlot({
        sessionId: 'main',
        memberId: cp.id,
        dutyLabel: cp.role,
        isCorePost: true,
        onDuty: true,
        rawStatus: cp.status || 'unmarked'
      });
    }

    for (const dt of rawEv.dutyTeams || []) {
      const isCoreDispatchTeam = dt.teamId === 'mc-core';
      for (const m of dt.members || []) {
        if (!m.onDuty) continue;
        registerSlot({
          sessionId: 'main',
          memberId: m.id,
          teamId: isCoreDispatchTeam ? null : dt.teamId,
          dutyLabel: m.role,
          isCorePost: isCoreDispatchTeam,
          onDuty: true,
          rawStatus: m.status || 'unmarked'
        });
      }
    }

    if (rawEv.leadId && !attendanceSlots[makeSlotKey('main', rawEv.leadId)]) {
      registerSlot({
        sessionId: 'main',
        memberId: rawEv.leadId,
        teamId: '主席',
        dutyLabel: 'Event Lead',
        onDuty: true,
        rawStatus: preserveRecordedAttendance ? 'attended' : 'unmarked'
      });
    }
  }

  return {
    sessions,
    attendanceSlots,
    scheduledTeamIds: [...scheduledTeamIds]
  };
}

function hydrateStateFromCAData(caData, rules, options = {}) {
  let state = createInitialState(caData, rules);
  const { attendedEventIds = new Set(), focusPostDebriefEventId = null } = options;

  // Compute earliest anchor timestamp for clean hydration before any event
  const hydrateTs = Date.parse('2026-11-01T08:00:00+08:00');
  let cursorTs = hydrateTs;

  for (const rawEv of caData.EVENTS || []) {
    const preserveRecorded = Boolean(rawEv.isPast) || attendedEventIds.has(rawEv.id);
    const { sessions, attendanceSlots, scheduledTeamIds } = buildSessionsAndSlotsFromRawEvent(
      rawEv,
      state,
      rules,
      { preserveRecordedAttendance: preserveRecorded }
    );

    const contactToken = String(rawEv.noticeFields?.contact || rawEv.leadId || '')
      .split(/[\s/]+/)[0]
      .trim();
    const contactId = state.members[contactToken] ? contactToken : rawEv.leadId;

    const createRes = dispatch(
      state,
      {
        type: 'CREATE_EVENT',
        actorId: rawEv.leadId || '5A12',
        nowTs: cursorTs,
        event: {
          id: rawEv.id,
          name: rawEv.name,
          category: rawEv.category || rawEv.track,
          track: rawEv.track || 'Standard',
          leadTimeSchoolDays: rawEv.id === 'ev-assembly-1123' ? 1 : 7,
          dateIso: rawEv.dateIso,
          endDateIso: rawEv.dayShifts ? '2026-11-21' : rawEv.dateIso,
          venue: rawEv.venue,
          eventLeadId: rawEv.leadId || '5A12',
          teacherCodes: rawEv.teacherCodes || ['LFL'],
          brief: rawEv.brief,
          notice: {
            assemblyTime: rawEv.noticeFields?.time || rawEv.assembly || '',
            venue: rawEv.noticeFields?.venue || rawEv.venue || '',
            onSiteContactId: contactId
          },
          sessions,
          scheduledTeamIds,
          isCoreDispatch: Boolean(rawEv.dutyTeams?.some((t) => t.teamId === 'mc-core')),
          attendanceSlots,
          awardRounds: rawEv.awardRounds || [],
          script: {
            opening: rawEv.script?.opening || '',
            closing: rawEv.script?.closing || '',
            customBlocks: rawEv.script?.handoverNote
              ? [{ type: 'stageNote', text: rawEv.script.handoverNote }]
              : [],
            revision: 1
          }
        }
      },
      rules
    );

    if (createRes.ok) {
      state = createRes.state;
      cursorTs += 1000;
    }

    // Move into BRIEF_PENDING_REVIEW and confirm if already approved in seed
    const t1 = dispatch(
      state,
      { type: 'TRANSITION_EVENT', actorId: rawEv.leadId || '5A12', eventId: rawEv.id, toStatus: 'BRIEF_PENDING_REVIEW', nowTs: cursorTs },
      rules
    );
    if (t1.ok) {
      state = t1.state;
      cursorTs += 1000;
    }

    const approvingTeacher = (rawEv.teacherCodes || []).find((c) => state.teachers[c]?.isCaTeacher) || 'LFL';
    if (rawEv.briefApproved || rawEv.isPast || attendedEventIds.has(rawEv.id)) {
      const cf = dispatch(
        state,
        { type: 'CONFIRM_BRIEF', actorId: approvingTeacher, eventId: rawEv.id, nowTs: cursorTs },
        rules
      );
      if (cf.ok) {
        state = cf.state;
        cursorTs += 1000;
      }
      const t2 = dispatch(
        state,
        { type: 'TRANSITION_EVENT', actorId: rawEv.leadId || '5A12', eventId: rawEv.id, toStatus: 'CONFIRMED', nowTs: cursorTs },
        rules
      );
      if (t2.ok) {
        state = t2.state;
        cursorTs += 1000;
      }
    }

    // For past events (e.g. Info Day), advance lifecycle to DEBRIEF_OPEN with initial praises hydrated
    if (rawEv.isPast) {
      const ev = state.events[rawEv.id];
      ev.status = 'DEBRIEF_OPEN';
    }

    // Pre-confirm historical / already-attended gates so past events never spam roll-call modals.
    // Keep postDebriefConfirmedAt unset ONLY for the actively focused event in Demo 'after' mode.
    if (rawEv.isPast || attendedEventIds.has(rawEv.id)) {
      const ev = state.events[rawEv.id];
      const confirmPostDebrief = rawEv.id !== focusPostDebriefEventId;
      for (const slot of Object.values(ev.attendanceSlots || {})) {
        if (!slot.onDuty) continue;
        const scopeKey =
          slot.slotRole === 'EVENT_LEAD'
            ? '__EVENT_LEAD__'
            : slot.slotRole === 'CO_LEAD'
              ? '__LEADS__'
              : slot.teamId || '__POOL__';
        const gk = makeGateKey(slot.sessionId, scopeKey);
        if (!ev.rollCallGates[gk]) {
          ev.rollCallGates[gk] = {
            gateKey: gk,
            sessionId: slot.sessionId,
            scopeKey,
            state: 'COMPLETED',
            snoozeCount: 0,
            snoozeUntilTs: 0,
            delegatedToId: null,
            confirmedAt: hydrateTs,
            confirmedBy: 'SYSTEM',
            ...(confirmPostDebrief
              ? { postDebriefConfirmedAt: hydrateTs, postDebriefConfirmedBy: 'SYSTEM' }
              : {})
          };
        }
      }
    }
  }

  // Hydrate initial praises into matching events' debrief.signOuts
  for (const pr of caData.INITIAL_PRAISES || []) {
    const ev = state.events[pr.eventId];
    if (!ev) continue;
    ev.debrief.signOuts[pr.byId] = {
      skills: [...(pr.growth || [])],
      smooth: pr.smooth !== false,
      blocker: pr.blocker || '',
      nomineeId: pr.nomineeId,
      praiseTag: pr.tag || '',
      submittedAt: cursorTs
    };
  }

  // Keep auditLog clean of internal hydration bootstrap noise so UI Activity Log shows meaningful operational events
  const cleanState = structuredClone(state);
  cleanState.auditLog = [];
  cleanState.meta.seq = 0;
  cleanState.meta.lastClockTs = hydrateTs;
  return cleanState;
}

function formatTimeLabel(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const hh = String(d.getUTCHours() + 8).padStart(2, '0');
  const hNum = (d.getUTCHours() + 8) % 24;
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${String(hNum).padStart(2, '0')}:${mm}`;
}

function describeAuditEvent(evt, state) {
  const actorName =
    evt.actorId === 'SYSTEM'
      ? 'System'
      : state.teachers[evt.actorId]?.name || state.members[evt.actorId]?.name || evt.actorId;

  const targetName = (id) => state.teachers[id]?.name || state.members[id]?.name || id;
  const p = evt.payload || {};

  switch (evt.action) {
    case 'ATTENDANCE_MARKED':
    case 'TEACHER_POST_ARCHIVE_AMENDMENT': {
      const memberId = String(p.slotKey || '').split('::')[1] || '';
      return { actorName, summary: `Marked ${targetName(memberId)} as ${p.newStatus}` };
    }
    case 'LEAVE_REPORTED': {
      const memberId = String(p.slotKey || '').split('::')[1] || '';
      return { actorName, summary: `${targetName(memberId)} reported leave (${p.classifiedStatus})` };
    }
    case 'ROLL_CALL_SLA_BREACHED':
      return { actorName, summary: `Roll-call SLA escalated to ${p.tier}` };
    case 'ROLL_CALL_CONFIRMED': {
      const scopeLabel =
        state.teams[p.scopeKey]?.name ||
        (p.scopeKey === '__LEADS__' ? 'Co-Leads' : p.scopeKey === '__EVENT_LEAD__' ? 'Event Lead' : p.scopeKey);
      return { actorName, summary: `Confirmed arrival roll-call for ${scopeLabel}` };
    }
    case 'POST_DEBRIEF_ROLL_CALL_CONFIRMED': {
      const scopeLabel = state.teams[p.scopeKey]?.name || p.scopeKey;
      return { actorName, summary: `Confirmed post-debrief roll-call for ${scopeLabel}` };
    }
    case 'ROLL_CALL_DELEGATED': {
      const phaseTag = p.phase === 'POST_DEBRIEF' ? 'post-debrief roll-call' : 'roll-call';
      return { actorName, summary: `Delegated ${phaseTag} to ${targetName(p.delegateToId)}` };
    }
    case 'CONTACT_AUTO_REASSIGNED':
      return { actorName, summary: `On-site contact auto-reassigned to ${targetName(p.newContactId)}` };
    case 'BRIEF_CONFIRMED':
      return { actorName, summary: 'Confirmed Brief' };
    case 'BRIEF_EDITED_AND_INVALIDATED':
      return { actorName, summary: 'Edited Brief (re-confirmation required)' };
    case 'HANDOVER_INITIATED':
      return { actorName, summary: `Initiated handover to ${targetName(p.delegateId)}` };
    case 'HANDOVER_ACCEPTED':
      return { actorName, summary: 'Accepted Event Lead handover' };
    case 'HANDOVER_RETURNED':
      return { actorName, summary: 'Returned Event Lead control' };
    case 'TEACHER_TAKEOVER':
      return { actorName, summary: `Teacher takeover assigned to ${targetName(p.newLeadId)}` };
    case 'ROTATION_ASSIGNED':
      return { actorName, summary: 'Applied fair rotation assignment' };
    case 'ROTATION_OVERRIDDEN':
      return { actorName, summary: 'Overrode fair rotation assignment' };
    case 'POOL_SHIFT_CLAIMED':
      return { actorName, summary: 'Claimed Pool shift' };
    case 'POOL_SHIFT_DROPPED':
      return { actorName, summary: p.lateDrop ? 'Dropped Pool shift (<48h)' : 'Dropped Pool shift' };
    case 'AWARDEE_UPDATED':
      return { actorName, summary: 'Updated awardee list (Script synced)' };
    case 'DEBRIEF_SIGN_OUT_SUBMITTED':
      return { actorName, summary: 'Submitted 30s Sign-Out' };
    case 'DEBRIEF_CLOSE_OUT_SUBMITTED':
      return { actorName, summary: 'Submitted Leader Close-Out' };
    case 'CARRYOVER_CREATED':
      return { actorName, summary: 'Added Fix note to carryover queue' };
    case 'CREDENTIAL_COPIED':
      return { actorName, summary: `Copied credential for ${targetName(p.targetAccountCode)}` };
    case 'CREDENTIAL_PASSWORD_RESET':
      return { actorName, summary: `Reset password for ${targetName(p.targetAccountCode)}` };
    case 'CREDENTIAL_OWN_PASSWORD_CHANGED':
      return { actorName, summary: 'Updated own account password' };
    case 'EVENT_TRANSITIONED':
      return { actorName, summary: `Event status changed to ${p.toStatus}` };
    default:
      return { actorName, summary: evt.action };
  }
}

/**
 * Create a live Zero-Drift Backend Bridge instance synchronously from (rules, caData).
 */
export function createBackendBridge(rules, caData) {
  let state = hydrateStateFromCAData(caData, rules);
  let activeEventFocusId = (caData.EVENTS && caData.EVENTS[0]?.id) || 'ev-assembly-1123';
  let activeClockPreset = 'before';
  let currentNowTs = state.meta.lastClockTs;
  const listeners = new Set();

  // Non-audited in-memory vault for user-chosen custom passwords (NEVER touches auditLog!)
  const customSecretVault = new Map();

  function notify() {
    for (const fn of listeners) {
      try {
        fn({ state, nowTs: currentNowTs, activeClockPreset, activeEventFocusId });
      } catch (_) {
        // Ignore subscriber UI errors
      }
    }
  }

  function getEventBounds(eventId) {
    const ev = state.events[eventId];
    if (!ev) return null;
    const sessions = Object.values(ev.sessions || {});
    if (sessions.length === 0) return null;
    const firstAssembly = Math.min(...sessions.map((s) => s.assemblyTs));
    const firstStart = Math.min(...sessions.map((s) => s.startTs));
    const lastEnd = Math.max(...sessions.map((s) => s.endTs));
    return { firstAssembly, firstStart, lastEnd };
  }

  function getClockPresets(eventId = activeEventFocusId) {
    const bounds = getEventBounds(eventId) || {
      firstAssembly: Date.parse('2026-11-23T07:45:00+08:00'),
      firstStart: Date.parse('2026-11-23T07:45:00+08:00'),
      lastEnd: Date.parse('2026-11-23T08:15:00+08:00')
    };

    return [
      {
        id: 'before',
        label: 'Before Event',
        ts: bounds.firstAssembly - 2 * DAY_MS,
        description: 'Pre-event prep (Debrief hidden, Roll-Call dormant)',
        active: activeClockPreset === 'before' && activeEventFocusId === eventId
      },
      {
        id: 'roll-call',
        label: 'T-15m Roll-Call',
        ts: bounds.firstAssembly - 15 * MIN_MS,
        description: 'Assembly window open (Proactive Gate for active leads only)',
        active: activeClockPreset === 'roll-call' && activeEventFocusId === eventId
      },
      {
        id: 'escalation',
        label: 'T+10m Escalation',
        ts: bounds.firstAssembly + 11 * MIN_MS,
        description: 'Roll-Call SLA breached (Auto-escalates to Event Lead)',
        active: activeClockPreset === 'escalation' && activeEventFocusId === eventId
      },
      {
        id: 'after',
        label: 'After Event',
        ts: bounds.lastEnd + 5 * MIN_MS,
        description: 'Event ended (Debrief unlocked for leaders & attended members)',
        active: activeClockPreset === 'after' && activeEventFocusId === eventId
      }
    ];
  }

  function ensureConfirmedForDemo(eventId, ts) {
    const ev = state.events[eventId];
    if (!ev) return;
    if (ev.status === 'DRAFT') {
      const r1 = dispatch(state, { type: 'TRANSITION_EVENT', actorId: ev.activeEventLeadId || '5A12', eventId, toStatus: 'BRIEF_PENDING_REVIEW', nowTs: ts }, rules);
      if (r1.ok) state = r1.state;
    }
    if (!state.events[eventId].briefApproved) {
      const caTeacher = (state.events[eventId].teacherCodes || []).find((c) => state.teachers[c]?.isCaTeacher) || 'LFL';
      const r2 = dispatch(state, { type: 'CONFIRM_BRIEF', actorId: caTeacher, eventId, nowTs: ts }, rules);
      if (r2.ok) state = r2.state;
    }
    if (state.events[eventId].status === 'BRIEF_PENDING_REVIEW') {
      const r3 = dispatch(state, { type: 'TRANSITION_EVENT', actorId: state.events[eventId].activeEventLeadId || '5A12', eventId, toStatus: 'CONFIRMED', nowTs: ts }, rules);
      if (r3.ok) state = r3.state;
    }
  }

  function setSimulatedClock(presetId, eventId = activeEventFocusId) {
    activeEventFocusId = eventId;
    const presets = getClockPresets(eventId);
    const chosen = presets.find((p) => p.id === presetId);
    if (!chosen) {
      return { ok: false, error: { code: 'UNKNOWN_PRESET', message: `Unknown clock preset ${presetId}` } };
    }

    // If demo user rewinds clock backwards, cleanly re-hydrate to that preset time while preserving credentials
    const savedCredentials = structuredClone(state.credentials);
    if (chosen.ts < state.meta.lastClockTs || presetId === 'before' || presetId === 'after') {
      const attendedSet = new Set();
      if (presetId === 'after') {
        attendedSet.add(eventId);
        for (const evId of Object.keys(state.events)) {
          const b = getEventBounds(evId);
          if (b && b.lastEnd <= chosen.ts) {
            attendedSet.add(evId);
          }
        }
      }
      state = hydrateStateFromCAData(caData, rules, {
        attendedEventIds: attendedSet,
        focusPostDebriefEventId: presetId === 'after' ? eventId : null
      });
      state.credentials = savedCredentials;
      currentNowTs = state.meta.lastClockTs;
    }

    if (presetId !== 'before') {
      ensureConfirmedForDemo(eventId, Math.max(state.meta.lastClockTs, chosen.ts - HOUR_MS));
    }

    const tickRes = tickClock(state, Math.max(state.meta.lastClockTs, chosen.ts), rules);
    if (tickRes.ok) {
      state = tickRes.state;
      currentNowTs = Math.max(state.meta.lastClockTs, chosen.ts);
    }

    activeClockPreset = presetId;
    notify();
    return {
      ok: true,
      presetId,
      eventId,
      nowTs: currentNowTs,
      emittedEvents: tickRes.events || []
    };
  }

  function dispatchCommand(cmd) {
    const nowTs = Math.max(currentNowTs, state.meta.lastClockTs, cmd.nowTs || 0);
    const res = dispatch(state, { ...cmd, nowTs }, rules);
    if (res.ok) {
      state = res.state;
      currentNowTs = Math.max(currentNowTs, state.meta.lastClockTs);
      notify();
    }
    return res;
  }

  return {
    rules,
    getState: () => structuredClone(state),
    getNowTs: () => currentNowTs,
    getActiveClockPreset: () => ({ presetId: activeClockPreset, eventId: activeEventFocusId, nowTs: currentNowTs }),
    getClockPresets,
    setSimulatedClock,

    getProactiveGates: (actorId) => evaluateProactiveGates(state, actorId, currentNowTs, rules),

    getEligibleRollCallDelegates: (eventId, sessionId, scopeKey, actorId) => {
      const ev = state.events[eventId];
      const sid = sessionId || (ev ? Object.keys(ev.sessions || {})[0] : null);
      return engineGetEligibleRollCallDelegates(state, eventId, sid, scopeKey, actorId, rules);
    },

    getDebriefAccess: (eventId, actorId) =>
      engineGetDebriefAccess(state, eventId, actorId, currentNowTs, rules),

    getScopedRoster: (eventId, actorId, sessionId = null) => {
      const ev = state.events[eventId];
      if (!ev) return [];
      const sid = sessionId || Object.keys(ev.sessions || {})[0];
      if (!sid) return [];
      return getScopedRosterView(state, eventId, sid, actorId, currentNowTs, rules);
    },

    getAutoRotationSuggestion: (eventId, teamIdsOrFuncs = ['mc', 'bs', 'rc'], options = {}) => {
      const ev = state.events[eventId];
      const sessions = ev ? Object.values(ev.sessions || {}) : [];
      const sess = options.sessionId && ev?.sessions?.[options.sessionId] ? ev.sessions[options.sessionId] : sessions[0];
      const funcs = [
        ...new Set(
          (teamIdsOrFuncs || []).map((t) => {
            if (state.teams[t]) return state.teams[t].func;
            return t;
          })
        )
      ];
      const results = {};
      for (const fn of funcs) {
        results[fn] = suggestFairRotation(
          state,
          {
            func: fn,
            count: options.count || (fn === 'mc' ? 2 : fn === 'bs' ? 3 : 4),
            eventId: ev ? ev.id : null,
            sessionId: sess ? sess.id : null,
            startTs: sess ? sess.startTs : null,
            endTs: sess ? sess.endTs : null,
            track: ev ? ev.track : options.track || 'Standard'
          },
          rules
        );
      }
      return results;
    },

    getCoreCandidates: (teamIdOrFunc, count = 2, eventId = null, options = {}) => {
      const ev = eventId ? state.events[eventId] : null;
      const sessions = ev ? Object.values(ev.sessions || {}) : [];
      const sess = sessions[0] || null;
      const isTeamId = Boolean(teamIdOrFunc && state.teams[teamIdOrFunc]);
      return selectCoreCandidates(
        state,
        {
          count,
          teamId: isTeamId ? teamIdOrFunc : null,
          func: !isTeamId && ['mc', 'bs', 'rc'].includes(teamIdOrFunc) ? teamIdOrFunc : null,
          eventId: ev ? ev.id : null,
          sessionId: sess ? sess.id : null,
          startTs: sess ? sess.startTs : null,
          endTs: sess ? sess.endTs : null,
          track: ev ? ev.track : 'Standard',
          requireSenior: Boolean(options.requireSenior),
          requireCampusTour: Boolean(options.requireCampusTour),
          isFullDayLead: Boolean(options.isFullDayLead)
        },
        rules
      );
    },

    getCoreStatus: (memberId) => computeCoreStatus(state, memberId, rules),

    getCompiledAwardeesAndScript: (eventId) => {
      const ev = state.events[eventId];
      if (!ev) return null;
      return compileTeleprompterScript(ev, state, rules);
    },

    getCarryoverNotes: (eventId) => getCarryoverNotesForEvent(state, eventId),

    getAnnualKPIs: () => computeAnnualKPIs(state, rules),

    getCredentialPermissions: (actorId, targetId) =>
      engineGetCredentialPermissions(state, actorId, targetId, rules),

    copyCredential: (actorId, targetId, reason = '') => {
      const res = dispatchCommand({
        type: 'COPY_ACCOUNT_CREDENTIAL',
        actorId,
        targetAccountCode: targetId,
        reason
      });
      if (!res.ok) return res;
      const customSecret = customSecretVault.get(targetId);
      return {
        ok: true,
        credential: {
          ...res.credential,
          demoPassword: customSecret || res.credential.demoPassword
        },
        error: null
      };
    },

    resetPassword: (actorId, targetId, reason = '') => {
      const res = dispatchCommand({
        type: 'RESET_ACCOUNT_PASSWORD',
        actorId,
        targetAccountCode: targetId,
        reason
      });
      if (res.ok) {
        customSecretVault.delete(targetId);
      }
      return res;
    },

    changeOwnPassword: (actorId, newPwd) => {
      const res = dispatchCommand({
        type: 'CHANGE_OWN_PASSWORD',
        actorId,
        targetAccountCode: actorId,
        newPassword: newPwd
      });
      if (res.ok) {
        customSecretVault.set(actorId, String(newPwd).trim());
      }
      return res;
    },

    dispatchCommand,

    getEventAuditLog: (eventId = null) => {
      const filtered = eventId
        ? state.auditLog.filter(
            (e) =>
              e.targetId === eventId ||
              String(e.targetId || '').startsWith(`${eventId}::`) ||
              e.payload?.eventId === eventId
          )
        : state.auditLog;

      return filtered
        .slice()
        .reverse()
        .map((evt) => {
          const { actorName, summary } = describeAuditEvent(evt, state);
          return {
            ts: evt.ts,
            timeLabel: formatTimeLabel(evt.ts),
            actorId: evt.actorId,
            actorName,
            summary,
            reason: evt.reason || '',
            action: evt.action,
            trigger: evt.trigger
          };
        });
    },

    resolveRole: (actorId, eventId = null) =>
      resolveActorRole(state, actorId, eventId ? state.events[eventId] : null),

    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    }
  };
}

/**
 * Async loader for browser & Node environments: fetches ./rules.json cleanly with zero bundler.
 */
export async function bootBackend(caData = globalThis.window?.CA_DATA) {
  let rules;
  if (typeof fetch === 'function' && typeof window !== 'undefined') {
    const resp = await fetch(new URL('./rules.json', import.meta.url));
    if (!resp.ok) throw new Error(`Failed to load rules.json (${resp.status})`);
    rules = await resp.json();
  } else {
    const fs = await import('node:fs');
    const url = new URL('./rules.json', import.meta.url);
    rules = JSON.parse(fs.readFileSync(url, 'utf8'));
  }

  const bridge = createBackendBridge(rules, caData);
  if (typeof window !== 'undefined') {
    window.CABackend = bridge;
    window.dispatchEvent(new CustomEvent('ca-backend-ready', { detail: bridge }));
  }
  return bridge;
}

// Auto-boot in browser if window.CA_DATA is already loaded
if (typeof window !== 'undefined' && window.CA_DATA) {
  window.CABackendReady = bootBackend(window.CA_DATA);
}
