/**
 * CA Event Centre 2.0 — Pure Zero-Dependency Domain Engine (ES Module)
 *
 * Zero-Drift Guarantee:
 * - Zero Node.js built-ins; runs identically in Node 24+, modern browsers (<script type="module">),
 *   Cloudflare Workers, and Supabase Edge Functions.
 * - Pure functional core: zero Date.now(), zero Math.random(), zero global mutable state.
 * - Append-only Event Sourcing: every state mutation emits immutable AuditEvent(s) applied via
 *   applyAuditEvent(), so projectStateFromLedger(seed, auditLog, rules) deterministically rebuilds state.
 */

const MIN_MS = 60 * 1000;
const HOUR_MS = 60 * MIN_MS;

function clone(obj) {
  return structuredClone(obj);
}

function parseFormFromClass(cls) {
  if (!cls || typeof cls !== 'string') return 0;
  const m = cls.match(/^(\d)/);
  return m ? Number(m[1]) : 0;
}

function normalizeNameKey(cls, name) {
  return `${String(cls || '').trim().toUpperCase()}::${String(name || '').trim()}`;
}

function computeNoticeHash(notice, scheduledTeamIds) {
  const teams = [...(scheduledTeamIds || [])].sort().join(',');
  return `${notice.assemblyTime || ''}|${notice.venue || ''}|${notice.onSiteContactId || ''}|${teams}`;
}

export function makeSlotKey(sessionId, memberId) {
  return `${sessionId}::${memberId}`;
}

export function makeGateKey(sessionId, scopeKey) {
  return `${sessionId}::${scopeKey}`;
}

/**
 * Resolve a person's effective role for a specific event (or globally if event is null).
 */
export function resolveActorRole(state, actorId, event = null) {
  if (!actorId) return null;
  const teacher = state.teachers[actorId];
  if (teacher) {
    return teacher.isCaTeacher ? 'CA_TEACHER' : 'HOST_TEACHER';
  }
  const member = state.members[actorId];
  if (!member) return null;

  if (event) {
    if (event.activeEventLeadId === actorId) return 'EVENT_LEAD';
    // Co-chairs retain EVENT_LEAD authority unless handover delegated away AND they are the original lead
    if (member.isChair) {
      if (
        event.handover &&
        event.handover.state === 'ACTIVE_DELEGATED' &&
        event.originalEventLeadId === actorId &&
        event.activeEventLeadId !== actorId
      ) {
        // Original lead stepped aside (e.g. receiving award on stage) -> temporarily CO_LEAD/observer, not active lead
        return 'MEMBER';
      }
      return 'EVENT_LEAD';
    }
    if (member.isCoLead) return 'CO_LEAD';
    return 'MEMBER';
  }

  if (member.isChair) return 'EVENT_LEAD';
  if (member.isCoLead) return 'CO_LEAD';
  return 'MEMBER';
}

export function isSlotUnavailableStatus(status) {
  return (
    status === 'LEAVE_EXCUSED' ||
    status === 'LEAVE_LATE_NOTICE' ||
    status === 'ABSENT_UNEXCUSED'
  );
}

export function isSlotAttendedStatus(status) {
  return status === 'ATTENDED' || status === 'COVERING';
}

/**
 * Determine whether actorId is currently ACTIVE_PRESENT or ON_LEAVE_OR_ABSENT for a given event & session.
 */
export function resolveActorPresence(state, event, sessionId, actorId) {
  const teacher = state.teachers[actorId];
  if (teacher) {
    if (event && (event.absentTeacherCodes || []).includes(actorId)) {
      return 'ON_LEAVE_OR_ABSENT';
    }
    return 'ACTIVE_PRESENT';
  }
  if (!event) return 'ACTIVE_PRESENT';
  if (sessionId) {
    const slot = event.attendanceSlots[makeSlotKey(sessionId, actorId)];
    if (slot && isSlotUnavailableStatus(slot.status)) {
      return 'ON_LEAVE_OR_ABSENT';
    }
  } else {
    // Check if unavailable across all sessions where scheduled
    const actorSlots = Object.values(event.attendanceSlots).filter(
      (s) => s.memberId === actorId && s.onDuty
    );
    if (actorSlots.length > 0 && actorSlots.every((s) => isSlotUnavailableStatus(s.status))) {
      return 'ON_LEAVE_OR_ABSENT';
    }
  }
  return 'ACTIVE_PRESENT';
}

/**
 * Determine time window for attendance RBAC on a session.
 */
export function resolveTimeWindow(event, session, nowTs, rules) {
  if (event.status === 'ARCHIVED') return 'ARCHIVED_LOCKED';
  if (event.status === 'CANCELLED') return 'ARCHIVED_LOCKED';
  if (event.status === 'DRAFT' || event.status === 'BRIEF_PENDING_REVIEW') return 'PRE_EVENT';

  const openBeforeMs = rules.proactiveGatePolicy.openBeforeAssemblyMinutes * MIN_MS;
  const slaT2Ms = rules.proactiveGatePolicy.slaEscalateToEventLeadMinutes * MIN_MS;
  const postHoursMs = rules.leadTimePolicy.postEventCorrectionHours * HOUR_MS;

  if (nowTs < session.assemblyTs - openBeforeMs) return 'PRE_EVENT';
  if (nowTs > session.endTs + postHoursMs) return 'ARCHIVED_LOCKED';
  if (nowTs > session.endTs || event.status === 'DEBRIEF_OPEN' || event.status === 'CLOSED') {
    return 'POST_EVENT_CORRECTION';
  }
  if (nowTs > session.assemblyTs + slaT2Ms) return 'SLA_BREACHED_LIVE';
  return 'ROLL_CALL_OPEN';
}

/**
 * Pure DMN Decision-Table Evaluator for MARK_ATTENDANCE RBAC.
 * Matches rules.rbac.markAttendanceTable with hitPolicy = FIRST.
 */
export function evaluateAttendanceRbac(ctx, rules) {
  const table = rules.rbac.markAttendanceTable.rules;
  for (const rule of table) {
    let matched = true;
    for (const [key, allowedValues] of Object.entries(rule.when)) {
      if (!allowedValues.includes(ctx[key])) {
        matched = false;
        break;
      }
    }
    if (matched) {
      return {
        decision: rule.then.decision,
        requiresReason: Boolean(rule.then.requiresReason),
        code: rule.then.code,
        ruleId: rule.id
      };
    }
  }
  return {
    decision: 'DENY',
    requiresReason: false,
    code: 'DEFAULT_DENY_NO_MATCH',
    ruleId: 'R99_FALLBACK'
  };
}

/**
 * Action-Level RBAC check from rules.rbac.actionMatrix.
 */
export function evaluateActionRbac(actorRole, action, rules) {
  const allowed = rules.rbac.actionMatrix[action];
  if (!allowed) {
    return { decision: 'DENY', code: 'UNKNOWN_ACTION' };
  }
  if (allowed.includes(actorRole)) {
    return { decision: 'ALLOW', code: 'ACTION_ALLOWED' };
  }
  return { decision: 'DENY', code: 'ACTION_FORBIDDEN_FOR_ROLE' };
}

/**
 * Compute active CA Teachers assigned to an event who are not marked absent.
 */
export function getActiveCaTeachers(state, event) {
  return (event.teacherCodes || []).filter((code) => {
    const t = state.teachers[code];
    return t && t.isCaTeacher && !(event.absentTeacherCodes || []).includes(code);
  });
}

/**
 * Compute effective escalation tier and accountable actor IDs for a roll-call scope.
 * scopeKey: teamId (e.g. 'mc-a') | '__LEADS__' | '__EVENT_LEAD__'
 */
export function computeEffectiveEscalationTier(state, eventId, sessionId, scopeKey, nowTs, rules) {
  const event = state.events[eventId];
  if (!event) return null;
  const session = event.sessions[sessionId];
  if (!session) return null;

  const gateKey = makeGateKey(sessionId, scopeKey);
  const gate = event.rollCallGates[gateKey] || {
    gateKey,
    sessionId,
    scopeKey,
    state: 'DORMANT',
    snoozeCount: 0,
    snoozeUntilTs: 0,
    delegatedToId: null
  };

  const activeCaTeachers = getActiveCaTeachers(state, event);
  const eventLeadActive =
    event.activeEventLeadId &&
    resolveActorPresence(state, event, sessionId, event.activeEventLeadId) === 'ACTIVE_PRESENT';

  const slaT2Ts = session.assemblyTs + rules.proactiveGatePolicy.slaEscalateToEventLeadMinutes * MIN_MS;
  const slaT3Ts = session.assemblyTs + rules.proactiveGatePolicy.slaEscalateToCaTeacherMinutes * MIN_MS;
  const pastSlaT2 = nowTs > slaT2Ts;
  const pastSlaT3 = nowTs > slaT3Ts || nowTs > session.endTs;

  // Scope: Event Lead slot -> marked by CA Teacher (or explicitly delegated CA Teacher)
  if (scopeKey === '__EVENT_LEAD__') {
    if (
      gate.delegatedToId &&
      activeCaTeachers.includes(gate.delegatedToId) &&
      resolveActorPresence(state, event, sessionId, gate.delegatedToId) === 'ACTIVE_PRESENT'
    ) {
      return {
        tier: 'TIER_3_CA_TEACHER',
        accountableActorIds: [gate.delegatedToId],
        slaT2Ts,
        slaT3Ts,
        reason: 'EXPLICIT_DELEGATION_TO_CA_TEACHER'
      };
    }
    return {
      tier: 'TIER_3_CA_TEACHER',
      accountableActorIds: activeCaTeachers,
      slaT2Ts,
      slaT3Ts,
      reason: 'EVENT_LEAD_OVERSIGHT'
    };
  }

  // Scope: Co-Lead slots -> owned by Active Event Lead, escalated to CA Teacher if lead absent or past T3
  if (scopeKey === '__LEADS__') {
    if (
      gate.delegatedToId &&
      resolveActorPresence(state, event, sessionId, gate.delegatedToId) === 'ACTIVE_PRESENT'
    ) {
      const delegateRole = resolveActorRole(state, gate.delegatedToId, event);
      if (delegateRole === 'CA_TEACHER' && activeCaTeachers.includes(gate.delegatedToId)) {
        return {
          tier: 'TIER_3_CA_TEACHER',
          accountableActorIds: [gate.delegatedToId],
          slaT2Ts,
          slaT3Ts,
          reason: 'EXPLICIT_DELEGATION_TO_CA_TEACHER'
        };
      }
      if (delegateRole === 'EVENT_LEAD' && (!pastSlaT3 || gate.delegatedByRole === 'CA_TEACHER')) {
        return {
          tier: 'TIER_2_EVENT_LEAD',
          accountableActorIds: [gate.delegatedToId],
          slaT2Ts,
          slaT3Ts,
          reason: 'EXPLICIT_DELEGATION_TO_CHAIR'
        };
      }
    }
    if (!eventLeadActive || pastSlaT3) {
      return {
        tier: 'TIER_3_CA_TEACHER',
        accountableActorIds: activeCaTeachers,
        slaT2Ts,
        slaT3Ts,
        reason: !eventLeadActive ? 'EVENT_LEAD_UNAVAILABLE' : 'LEADS_ROLL_CALL_SLA_T3_BREACH'
      };
    }
    return {
      tier: 'TIER_2_EVENT_LEAD',
      accountableActorIds: [event.activeEventLeadId],
      slaT2Ts,
      slaT3Ts,
      reason: 'EVENT_LEAD_MARKS_CO_LEADS'
    };
  }

  // Scope: Team Members (or Zone/Pool)
  const team = state.teams[scopeKey];
  const primaryLeadId = team && team.leadIds ? team.leadIds[0] : null;
  const deputyLeadId = team && team.leadIds ? team.leadIds[1] : null;

  const isLeadAvailableOnEvent = (leadId) => {
    if (!leadId) return false;
    const m = state.members[leadId];
    if (!m || m.status === 'ARCHIVED_INACTIVE') return false;
    // Must not be marked leave/absent for this session
    if (resolveActorPresence(state, event, sessionId, leadId) !== 'ACTIVE_PRESENT') return false;
    // If lead has a slot in this session, must be onDuty; if team is scheduled without explicit lead slot, still accountable unless unavailable
    const slot = event.attendanceSlots[makeSlotKey(sessionId, leadId)];
    if (slot && !slot.onDuty) return false;
    return true;
  };

  // Explicit delegation takes effect if delegate is active & holds a valid role for this scope
  if (gate.delegatedToId && resolveActorPresence(state, event, sessionId, gate.delegatedToId) === 'ACTIVE_PRESENT') {
    const delegateRole = resolveActorRole(state, gate.delegatedToId, event);
    if (delegateRole === 'CA_TEACHER' && activeCaTeachers.includes(gate.delegatedToId)) {
      return {
        tier: 'TIER_3_CA_TEACHER',
        accountableActorIds: [gate.delegatedToId],
        slaT2Ts,
        slaT3Ts,
        reason: 'EXPLICIT_DELEGATION_TO_CA_TEACHER'
      };
    }
    if (!pastSlaT3 || gate.delegatedByRole === 'CA_TEACHER') {
      if (delegateRole === 'EVENT_LEAD') {
        return {
          tier: 'TIER_2_EVENT_LEAD',
          accountableActorIds: [gate.delegatedToId],
          slaT2Ts,
          slaT3Ts,
          reason: 'EXPLICIT_DELEGATION_TO_EVENT_LEAD'
        };
      }
      if (
        delegateRole === 'CO_LEAD' &&
        team &&
        (team.leadIds || []).includes(gate.delegatedToId) &&
        (!pastSlaT2 || gate.delegatedByRole === 'EVENT_LEAD' || gate.delegatedByRole === 'CA_TEACHER')
      ) {
        return {
          tier: gate.delegatedToId === primaryLeadId ? 'TIER_0_OWN_LEAD' : 'TIER_1_CO_LEAD_BACKUP',
          accountableActorIds: [gate.delegatedToId],
          slaT2Ts,
          slaT3Ts,
          reason: 'EXPLICIT_DELEGATION_TO_CO_LEAD'
        };
      }
    }
  }

  // Tier 3 SLA breach or event ended -> CA Teacher
  if (pastSlaT3) {
    return {
      tier: 'TIER_3_CA_TEACHER',
      accountableActorIds: activeCaTeachers,
      slaT2Ts,
      slaT3Ts,
      reason: 'SLA_T3_OR_EVENT_END_BREACH'
    };
  }

  // Tier 2 SLA breach -> Active Event Lead (or CA Teacher if Event Lead unavailable)
  if (pastSlaT2) {
    if (eventLeadActive) {
      return {
        tier: 'TIER_2_EVENT_LEAD',
        accountableActorIds: [event.activeEventLeadId],
        slaT2Ts,
        slaT3Ts,
        reason: 'SLA_T2_BREACH'
      };
    }
    return {
      tier: 'TIER_3_CA_TEACHER',
      accountableActorIds: activeCaTeachers,
      slaT2Ts,
      slaT3Ts,
      reason: 'SLA_T2_AND_EVENT_LEAD_UNAVAILABLE'
    };
  }

  // Normal window: check Primary Co-Lead -> Deputy Co-Lead -> Event Lead -> CA Teacher
  if (isLeadAvailableOnEvent(primaryLeadId)) {
    return {
      tier: 'TIER_0_OWN_LEAD',
      accountableActorIds: [primaryLeadId],
      slaT2Ts,
      slaT3Ts,
      reason: 'PRIMARY_CO_LEAD_ACTIVE'
    };
  }
  if (isLeadAvailableOnEvent(deputyLeadId)) {
    return {
      tier: 'TIER_1_CO_LEAD_BACKUP',
      accountableActorIds: [deputyLeadId],
      slaT2Ts,
      slaT3Ts,
      reason: 'PRIMARY_CO_LEAD_UNAVAILABLE_PARTNER_BACKUP'
    };
  }
  if (eventLeadActive) {
    return {
      tier: 'TIER_2_EVENT_LEAD',
      accountableActorIds: [event.activeEventLeadId],
      slaT2Ts,
      slaT3Ts,
      reason: 'BOTH_CO_LEADS_UNAVAILABLE'
    };
  }
  return {
    tier: 'TIER_3_CA_TEACHER',
    accountableActorIds: activeCaTeachers,
    slaT2Ts,
    slaT3Ts,
    reason: 'ALL_STUDENT_LEADS_UNAVAILABLE'
  };
}

function getScopeOnDutySlots(event, sessionId, scopeKey, excludeActorId = null) {
  return Object.values(event.attendanceSlots || {})
    .filter((s) => {
      if (s.sessionId !== sessionId || !s.onDuty) return false;
      if (excludeActorId && s.memberId === excludeActorId) return false;
      const slotScope =
        s.slotRole === 'EVENT_LEAD'
          ? '__EVENT_LEAD__'
          : s.slotRole === 'CO_LEAD'
            ? '__LEADS__'
            : s.teamId || '__POOL__';
      return slotScope === scopeKey;
    })
    .sort((a, b) => a.memberId.localeCompare(b.memberId));
}

/**
 * Compute accountable actors for a team's Post-Debrief Roll-Call Re-Confirmation gate.
 */
export function computePostDebriefAccountability(state, event, sessionId, teamId) {
  if (!event || event.status !== 'DEBRIEF_OPEN') return null;
  const team = state.teams?.[teamId];
  if (!team) return null;

  const baseGateKey = makeGateKey(sessionId, teamId);
  const gate = event.rollCallGates?.[baseGateKey] || {};

  // 1. Explicit post-debrief delegation takes precedence while delegate remains active & valid
  if (
    gate.postDebriefDelegatedToId &&
    resolveActorPresence(state, event, sessionId, gate.postDebriefDelegatedToId) === 'ACTIVE_PRESENT'
  ) {
    const delId = gate.postDebriefDelegatedToId;
    const delRole = resolveActorRole(state, delId, event);
    const activeCaTeachers = getActiveCaTeachers(state, event);
    if (delRole === 'CA_TEACHER' && activeCaTeachers.includes(delId)) {
      return {
        tier: 'TIER_3_CA_TEACHER',
        accountableActorIds: [delId],
        reason: 'POST_DEBRIEF_DELEGATED_TO_CA_TEACHER'
      };
    }
    if (delRole === 'EVENT_LEAD') {
      return {
        tier: 'TIER_2_EVENT_LEAD',
        accountableActorIds: [delId],
        reason: 'POST_DEBRIEF_DELEGATED_TO_EVENT_LEAD'
      };
    }
    if (delRole === 'CO_LEAD' && (team.leadIds || []).includes(delId)) {
      const primaryLeadId = team.leadIds[0] || null;
      return {
        tier: delId === primaryLeadId ? 'TIER_0_OWN_LEAD' : 'TIER_1_CO_LEAD_BACKUP',
        accountableActorIds: [delId],
        reason: 'POST_DEBRIEF_DELEGATED_TO_CO_LEAD'
      };
    }
  }

  // 2. Default: every ACTIVE_PRESENT Group Lead (Co-Lead) of `teamId`
  const activeLeads = (team.leadIds || []).filter((leadId) => {
    const m = state.members?.[leadId];
    if (!m || m.status === 'ARCHIVED_INACTIVE') return false;
    if (resolveActorPresence(state, event, sessionId, leadId) !== 'ACTIVE_PRESENT') return false;
    const slot = event.attendanceSlots?.[makeSlotKey(sessionId, leadId)];
    if (slot && !slot.onDuty) return false;
    return true;
  });

  if (activeLeads.length === 0) return null;
  const primaryLeadId = team.leadIds[0] || null;
  return {
    tier: activeLeads.includes(primaryLeadId) ? 'TIER_0_OWN_LEAD' : 'TIER_1_CO_LEAD_BACKUP',
    accountableActorIds: activeLeads,
    reason: 'POST_DEBRIEF_GROUP_LEAD_RECONFIRM'
  };
}

/**
 * Single source of truth for eligible roll-call delegates (shared identically by UI & DELEGATE_ROLL_CALL).
 * Guarantees: every candidate returned here passes DELEGATE_ROLL_CALL eligibility when actorId is accountable.
 */
export function getEligibleRollCallDelegates(state, eventId, sessionId, scopeKey, actorId, rules) {
  const event = state.events?.[eventId];
  if (!event) return [];
  const session = sessionId ? event.sessions?.[sessionId] : null;
  if (sessionId && !session) return [];

  const actorRole = resolveActorRole(state, actorId, event);
  if (!actorRole) return [];

  const candidates = [];
  const seen = new Set();

  const addCandidate = (id, kind, name, roleLabel) => {
    if (!id || id === actorId || seen.has(id)) return;
    if (resolveActorPresence(state, event, sessionId || null, id) !== 'ACTIVE_PRESENT') return;
    seen.add(id);
    candidates.push({ id, kind, name, roleLabel });
  };

  // 1. Partner Co-Lead of `scopeKey` team
  const team = state.teams?.[scopeKey];
  if (team && Array.isArray(team.leadIds)) {
    for (const lid of team.leadIds) {
      const m = state.members?.[lid];
      if (!m || m.status === 'ARCHIVED_INACTIVE') continue;
      addCandidate(
        m.id,
        'student',
        m.name,
        m.coLeadRank === 1 ? '正隊長（拍檔）' : '副隊長（拍檔）'
      );
    }
  }

  // 2. Active Event Lead
  if (event.activeEventLeadId) {
    const leadTeacher = state.teachers?.[event.activeEventLeadId];
    const leadMember = state.members?.[event.activeEventLeadId];
    if (leadTeacher && leadTeacher.isCaTeacher) {
      addCandidate(leadTeacher.code, 'teacher', leadTeacher.name, 'Event Lead (CA Teacher)');
    } else if (leadMember && leadMember.status !== 'ARCHIVED_INACTIVE') {
      addCandidate(leadMember.id, 'student', leadMember.name, 'Event Lead');
    }
  }

  // 3. Another active Chair (when scopeKey === '__LEADS__' or Event Lead is delegating)
  const isEventLeadDelegating =
    scopeKey === '__LEADS__' ||
    actorRole === 'EVENT_LEAD' ||
    actorId === event.activeEventLeadId;
  if (isEventLeadDelegating) {
    const chairs = Object.values(state.members || {})
      .filter((m) => m.isChair && m.status !== 'ARCHIVED_INACTIVE' && m.id !== actorId)
      .sort((a, b) => a.id.localeCompare(b.id));
    for (const ch of chairs) {
      if (resolveActorRole(state, ch.id, event) !== 'EVENT_LEAD') continue;
      addCandidate(ch.id, 'student', ch.name, '主席 / Chair');
    }
  }

  // 4. Supervising CA Teacher assigned to that event
  const activeCaTeachers = getActiveCaTeachers(state, event);
  for (const tc of activeCaTeachers) {
    const t = state.teachers?.[tc];
    if (!t) continue;
    addCandidate(t.code, 'teacher', t.name, 'CA Teacher');
  }

  return candidates;
}

/**
 * 1. AUTO CORE ELIGIBILITY & SELECTION ENGINE
 */
export function computeMemberEffectiveWorkload(member, rules) {
  const w = rules.fairRotationRules.workloadWeights;
  return (
    member.stats.attended * w.regularDuty +
    member.stats.covering * w.coveringDuty +
    member.stats.poolShifts * w.poolShift +
    member.stats.coreDispatches * w.coreDispatch
  );
}

export function computeCoreStatus(state, memberId, rules) {
  const member = state.members[memberId];
  if (!member) return null;
  const cfg = rules.coreEligibilityRules;

  const totalAttendance =
    member.baselineAttendanceCount +
    member.stats.attended +
    member.stats.covering +
    member.stats.poolShifts;

  const progress = Math.min(1, totalAttendance / cfg.minAttendanceForCore);
  const needsCareCheck = member.stats.sickLeavesInTerm >= cfg.careWatchSickLeaveThreshold;
  const cleanupRecommended =
    member.status === 'ACTIVE' &&
    member.stats.consecutiveNoShow >= cfg.inactivityNoShowCleanupThreshold;

  if (member.status === 'ARCHIVED_INACTIVE') {
    return {
      memberId,
      coreStatus: 'INELIGIBLE',
      isCore: false,
      progress,
      totalAttendance,
      rehabRemaining: 0,
      overridden: false,
      needsCareCheck,
      cleanupRecommended: false,
      reason: 'MEMBER_ARCHIVED_INACTIVE'
    };
  }

  if (member.coreOverride) {
    const isCore = member.coreOverride.mode === 'FORCE_CORE';
    return {
      memberId,
      coreStatus: isCore ? 'CORE' : 'CORE_PROBATION',
      isCore,
      progress: isCore ? 1 : progress,
      totalAttendance,
      rehabRemaining: isCore ? 0 : cfg.rehabConsecutiveOnTimeRequired,
      overridden: true,
      overrideReason: member.coreOverride.reason,
      needsCareCheck,
      cleanupRecommended,
      reason: `MANUAL_OVERRIDE_${member.coreOverride.mode}`
    };
  }

  const hasUnexcused = member.stats.unexcusedAbsences > cfg.maxUnexcusedAbsencesInTerm;
  const rehabilitated =
    member.stats.rehabOnTimeStreak >= cfg.rehabConsecutiveOnTimeRequired;

  if (hasUnexcused && !rehabilitated) {
    return {
      memberId,
      coreStatus: 'CORE_PROBATION',
      isCore: false,
      progress,
      totalAttendance,
      rehabRemaining: Math.max(0, cfg.rehabConsecutiveOnTimeRequired - member.stats.rehabOnTimeStreak),
      overridden: false,
      needsCareCheck,
      cleanupRecommended,
      reason: 'UNEXCUSED_ABSENCE_PROBATION'
    };
  }

  const meetsThreshold = totalAttendance >= cfg.minAttendanceForCore || member.baselineCoreFlag;
  return {
    memberId,
    coreStatus: meetsThreshold ? 'CORE' : 'PROGRESSING',
    isCore: meetsThreshold,
    progress: meetsThreshold ? 1 : progress,
    totalAttendance,
    rehabRemaining: 0,
    overridden: false,
    needsCareCheck,
    cleanupRecommended,
    reason: meetsThreshold ? 'QUALIFIED_CORE' : 'BUILDING_ATTENDANCE'
  };
}

/**
 * Check whether a member has an overlapping duty/Pool shift in any active event during [startTs, endTs).
 */
export function hasTimeOverlap(state, memberId, startTs, endTs, ignoreEventId = null, ignoreSessionId = null) {
  if (typeof startTs !== 'number' || typeof endTs !== 'number' || endTs <= startTs) return false;
  for (const ev of Object.values(state.events)) {
    if (ev.status === 'CANCELLED' || ev.status === 'ARCHIVED') continue;
    for (const session of Object.values(ev.sessions || {})) {
      if (ev.id === ignoreEventId && session.id === ignoreSessionId) continue;
      const overlaps = startTs < session.endTs && endTs > session.startTs;
      if (!overlaps) continue;
      const slot = ev.attendanceSlots[makeSlotKey(session.id, memberId)];
      if (slot && slot.onDuty && !isSlotUnavailableStatus(slot.status)) {
        return true;
      }
    }
  }
  return false;
}

export function selectCoreCandidates(state, order, rules) {
  const {
    count = 1,
    func = null,
    teamId = null,
    requireSenior = false,
    requireCampusTour = false,
    eventId = null,
    sessionId = null,
    startTs = null,
    endTs = null,
    track = 'Standard',
    isFullDayLead = false,
    excludeMemberIds = []
  } = order;

  const excluded = new Set(excludeMemberIds);
  const warnings = [];
  const eligible = [];

  for (const member of Object.values(state.members)) {
    if (member.status !== 'ACTIVE') continue;
    if (member.isChair) continue; // Chairs coordinate, do not replace member posts by default
    if (rules.constants.nonRotationTeams.includes(member.teamName)) continue;
    if (excluded.has(member.id)) continue;

    if (teamId && member.teamId !== teamId) continue;
    if (func) {
      const team = state.teams[member.teamId];
      if (!team || team.func !== func) continue;
    }

    const coreInfo = computeCoreStatus(state, member.id, rules);
    if (!coreInfo || !coreInfo.isCore) continue;

    if (requireSenior && member.form < rules.coreEligibilityRules.minSeniorForm) continue;
    if (requireCampusTour && !member.campusTour) continue;

    if (
      track === 'Special' &&
      isFullDayLead &&
      member.dualOfficeholder &&
      rules.fairRotationRules.dualOfficeholderPolicy.blockAsSpecialFullDayLead
    ) {
      continue;
    }

    if (eventId && state.events[eventId]) {
      const presence = resolveActorPresence(state, state.events[eventId], sessionId, member.id);
      if (presence === 'ON_LEAVE_OR_ABSENT') continue;
    }

    if (startTs != null && endTs != null && hasTimeOverlap(state, member.id, startTs, endTs, eventId, sessionId)) {
      continue;
    }

    eligible.push({
      memberId: member.id,
      name: member.name,
      teamId: member.teamId,
      form: member.form,
      coreInfo,
      effectiveWorkload: computeMemberEffectiveWorkload(member, rules),
      lastDutyTs: member.stats.lastDutyTs || 0,
      totalAttendance: coreInfo.totalAttendance,
      coveringCredit: member.stats.covering
    });
  }

  eligible.sort((a, b) => {
    if (a.effectiveWorkload !== b.effectiveWorkload) return a.effectiveWorkload - b.effectiveWorkload;
    if (a.lastDutyTs !== b.lastDutyTs) return a.lastDutyTs - b.lastDutyTs;
    if (b.totalAttendance !== a.totalAttendance) return b.totalAttendance - a.totalAttendance;
    return a.memberId.localeCompare(b.memberId);
  });

  const selected = eligible.slice(0, count);
  const shortfall = Math.max(0, count - selected.length);
  if (shortfall > 0) {
    warnings.push(`CORE_SHORTFALL_${shortfall}`);
  }

  return {
    selected,
    rankedEligible: eligible,
    shortfall,
    warnings
  };
}

/**
 * 2. AUTO FAIR ROTATION ENGINE (輪班引擎)
 */
export function suggestFairRotation(state, request, rules) {
  const {
    func,
    count = 2,
    eventId = null,
    sessionId = null,
    startTs = null,
    endTs = null,
    track = 'Standard',
    excludeMemberIds = []
  } = request;

  const excluded = new Set(excludeMemberIds);
  const candidateTeams = Object.values(state.teams).filter((t) => t.func === func);
  const evaluations = [];

  for (const team of candidateTeams) {
    const teamMembers = Object.values(state.members).filter(
      (m) => m.teamId === team.id && m.status === 'ACTIVE'
    );
    const totalActive = teamMembers.length;

    const availableCoLeads = [];
    const availableMembers = [];

    for (const m of teamMembers) {
      if (excluded.has(m.id)) continue;
      // Skip members flagged for cleanup (2+ consecutive no-shows)
      if (m.stats.consecutiveNoShow >= rules.coreEligibilityRules.inactivityNoShowCleanupThreshold) {
        continue;
      }
      if (eventId && state.events[eventId]) {
        if (resolveActorPresence(state, state.events[eventId], sessionId, m.id) === 'ON_LEAVE_OR_ABSENT') {
          continue;
        }
      }
      if (startTs != null && endTs != null && hasTimeOverlap(state, m.id, startTs, endTs, eventId, sessionId)) {
        continue;
      }

      const entry = {
        memberId: m.id,
        name: m.name,
        teamId: m.teamId,
        isCoLead: m.isCoLead,
        coLeadRank: m.coLeadRank,
        dualOfficeholder: Boolean(m.dualOfficeholder),
        effectiveWorkload: computeMemberEffectiveWorkload(m, rules),
        lastDutyTs: m.stats.lastDutyTs || 0,
        totalAttendance: m.baselineAttendanceCount + m.stats.attended + m.stats.covering + m.stats.poolShifts
      };

      if (m.isCoLead) {
        if (
          track === 'Special' &&
          m.dualOfficeholder &&
          rules.fairRotationRules.dualOfficeholderPolicy.blockAsSpecialFullDayLead
        ) {
          // Dual-officeholder excluded from full-day Special Co-Lead anchor
          continue;
        }
        availableCoLeads.push(entry);
      } else {
        availableMembers.push(entry);
      }
    }

    availableCoLeads.sort((a, b) => a.coLeadRank - b.coLeadRank || a.memberId.localeCompare(b.memberId));
    availableMembers.sort((a, b) => {
      if (a.effectiveWorkload !== b.effectiveWorkload) return a.effectiveWorkload - b.effectiveWorkload;
      if (a.lastDutyTs !== b.lastDutyTs) return a.lastDutyTs - b.lastDutyTs;
      if (a.totalAttendance !== b.totalAttendance) return a.totalAttendance - b.totalAttendance;
      return a.memberId.localeCompare(b.memberId);
    });

    const healthyCount = availableMembers.length + availableCoLeads.length;
    evaluations.push({
      teamId: team.id,
      teamName: team.name,
      standardRotationCount: team.standardRotationCount || 0,
      lastServedTs: team.lastServedTs || 0,
      hasEnoughHealthyMembers: availableMembers.length >= count ? 1 : 0,
      hasAvailableCoLead: availableCoLeads.length > 0 ? 1 : 0,
      healthyAvailabilityRatio: totalActive > 0 ? healthyCount / totalActive : 0,
      availableCoLeads,
      availableMembers,
      recommendedMembers: availableMembers.slice(0, count),
      backupMembers: availableMembers.slice(count, count + 2),
      shortfall: Math.max(0, count - availableMembers.length)
    });
  }

  evaluations.sort((a, b) => {
    if (b.hasEnoughHealthyMembers !== a.hasEnoughHealthyMembers) {
      return b.hasEnoughHealthyMembers - a.hasEnoughHealthyMembers;
    }
    if (b.hasAvailableCoLead !== a.hasAvailableCoLead) {
      return b.hasAvailableCoLead - a.hasAvailableCoLead;
    }
    if (a.standardRotationCount !== b.standardRotationCount) {
      return a.standardRotationCount - b.standardRotationCount;
    }
    if (a.lastServedTs !== b.lastServedTs) {
      return a.lastServedTs - b.lastServedTs;
    }
    if (b.healthyAvailabilityRatio !== a.healthyAvailabilityRatio) {
      return b.healthyAvailabilityRatio - a.healthyAvailabilityRatio;
    }
    return a.teamId.localeCompare(b.teamId);
  });

  const best = evaluations[0] || null;
  const alt = evaluations[1] || null;
  const warnings = [];
  if (best) {
    if (!best.hasEnoughHealthyMembers) warnings.push('TEAM_UNDERSTAFFED_OPEN_POOL_RECOMMENDED');
    if (!best.hasAvailableCoLead) warnings.push('NO_AVAILABLE_CO_LEAD_EVENT_LEAD_ESCALATION_ARMED');
  }

  return {
    recommendedTeamId: best ? best.teamId : null,
    alternateTeamId: alt ? alt.teamId : null,
    recommendedCoLeads: best ? best.availableCoLeads : [],
    recommendedMembers: best ? best.recommendedMembers : [],
    backupMembers: best ? best.backupMembers : [],
    shortfall: best ? best.shortfall : count,
    allTeamEvaluations: evaluations,
    warnings
  };
}

/**
 * 3. PROACTIVE TIME-TRIGGERED ROLL-CALL GATE ENGINE
 * Pure clock-driven forcing function: surfaces blocking roll-call gates ONLY to currently accountable active actors.
 */
export function evaluateProactiveGates(state, actorId, nowTs, rules) {
  const actorRoleGlobal = resolveActorRole(state, actorId, null);
  if (!actorRoleGlobal) {
    return { blockingGates: [], snoozedGates: [], debriefPrompts: [], staleNoticeAlerts: [] };
  }

  const openBeforeMs = rules.proactiveGatePolicy.openBeforeAssemblyMinutes * MIN_MS;
  const blockingGates = [];
  const snoozedGates = [];
  const debriefPrompts = [];
  const staleNoticeAlerts = [];

  for (const event of Object.values(state.events)) {
    if (event.status === 'DRAFT' || event.status === 'BRIEF_PENDING_REVIEW' || event.status === 'CANCELLED' || event.status === 'ARCHIVED') {
      continue;
    }

    const actorRole = resolveActorRole(state, actorId, event);

    // Stale Notice alert for leaders/event lead
    if (
      event.notice &&
      event.notice.stale &&
      (actorRole === 'EVENT_LEAD' || actorRole === 'CA_TEACHER') &&
      (event.status === 'CONFIRMED' || event.status === 'LIVE')
    ) {
      staleNoticeAlerts.push({
        eventId: event.id,
        eventName: event.name,
        reason: 'NOTICE_FIELDS_CHANGED_OR_CONTACT_REASSIGNED'
      });
    }

    // Non-blocking Debrief prompt ONLY for attended members when DEBRIEF_OPEN (zero next-login blocking modal!)
    if (event.status === 'DEBRIEF_OPEN') {
      const attendedThisEvent = Object.values(event.attendanceSlots).some(
        (s) => s.memberId === actorId && s.onDuty && isSlotAttendedStatus(s.status)
      );
      if (attendedThisEvent && !event.debrief.signOuts[actorId]) {
        debriefPrompts.push({
          eventId: event.id,
          eventName: event.name,
          blocking: false,
          mode: rules.proactiveGatePolicy.debriefPromptMode,
          type: 'SIGN_OUT_30S'
        });
      }
      if (
        (actorRole === 'CO_LEAD' || actorRole === 'EVENT_LEAD' || actorRole === 'CA_TEACHER') &&
        !event.debrief.closeOuts.some((c) => c.actorId === actorId)
      ) {
        debriefPrompts.push({
          eventId: event.id,
          eventName: event.name,
          blocking: false,
          mode: rules.proactiveGatePolicy.debriefPromptMode,
          type: 'LEADER_CLOSE_OUT'
        });
      }
    }

    // Evaluate roll-call gates for each session
    for (const session of Object.values(event.sessions || {})) {
      if (nowTs < session.assemblyTs - openBeforeMs) continue;

      const actorPresence = resolveActorPresence(state, event, session.id, actorId);
      if (actorPresence === 'ON_LEAVE_OR_ABSENT') continue; // Never spam absent/on-leave actors!

      // Group ALL on-duty slots in this session by roll-call scope
      const scopes = new Map();
      for (const slot of Object.values(event.attendanceSlots || {})) {
        if (slot.sessionId !== session.id || !slot.onDuty) continue;
        let scopeKey;
        if (slot.slotRole === 'EVENT_LEAD') scopeKey = '__EVENT_LEAD__';
        else if (slot.slotRole === 'CO_LEAD') scopeKey = '__LEADS__';
        else scopeKey = slot.teamId || '__POOL__';

        if (!scopes.has(scopeKey)) scopes.set(scopeKey, []);
        scopes.get(scopeKey).push(slot);
      }

      // Phase A: ARRIVAL roll-call gates (mandatory explicit CONFIRM_ROLL_CALL; snooze disabled)
      for (const [scopeKey, allScopeSlots] of scopes.entries()) {
        const actionableSlots = allScopeSlots
          .filter((s) => s.memberId !== actorId)
          .sort((a, b) => a.memberId.localeCompare(b.memberId));
        if (actionableSlots.length === 0) continue;

        const baseGateKey = makeGateKey(session.id, scopeKey);
        const gate = event.rollCallGates[baseGateKey] || {};
        if (gate.confirmedAt) continue; // Explicitly confirmed -> no longer blocking

        const unmarkedSlots = actionableSlots.filter((s) => s.status === 'UNMARKED');

        // During CONFIRMED/LIVE: gate stays blocking until explicit CONFIRM_ROLL_CALL (even when unmarkedCount === 0).
        // During DEBRIEF_OPEN: only keep ARRIVAL gate blocking as Tier 3 safety net if unmarked slots remain.
        if (event.status === 'DEBRIEF_OPEN') {
          if (unmarkedSlots.length === 0) continue;
        } else if (event.status !== 'CONFIRMED' && event.status !== 'LIVE') {
          continue;
        }

        const escalation = computeEffectiveEscalationTier(
          state,
          event.id,
          session.id,
          scopeKey,
          nowTs,
          rules
        );
        if (!escalation) continue;
        if (!escalation.accountableActorIds.includes(actorId)) continue; // Zero Gate Spam!

        // Respect teacher low-friction principle: do not interrupt CA Teacher with a blocking
        // modal for the Event Lead's own slot during the normal window; surface only past T+20m / end SLA
        if (
          scopeKey === '__EVENT_LEAD__' &&
          actorRole === 'CA_TEACHER' &&
          nowTs <= escalation.slaT3Ts &&
          nowTs <= session.endTs
        ) {
          continue;
        }

        const slaDeadlineTs =
          escalation.tier === 'TIER_0_OWN_LEAD' || escalation.tier === 'TIER_1_CO_LEAD_BACKUP'
            ? escalation.slaT2Ts
            : escalation.slaT3Ts;

        blockingGates.push({
          gateKey: baseGateKey,
          eventId: event.id,
          eventName: event.name,
          sessionId: session.id,
          sessionLabel: session.label,
          scopeKey,
          phase: 'ARRIVAL',
          tier: escalation.tier,
          escalationReason: escalation.reason,
          allMembers: actionableSlots.map((s) => ({ memberId: s.memberId, status: s.status })),
          unmarkedCount: unmarkedSlots.length,
          unmarkedMemberIds: unmarkedSlots.map((s) => s.memberId),
          canConfirm: unmarkedSlots.length === 0,
          canClose: false,
          canSnooze: false,
          remainingSnoozes: 0,
          snoozeUntilTs: 0,
          slaDeadlineTs,
          eligibleDelegates: getEligibleRollCallDelegates(state, event.id, session.id, scopeKey, actorId, rules)
        });
      }

      // Phase B: POST_DEBRIEF Group Lead roll-call re-confirmation gates (when DEBRIEF_OPEN)
      if (event.status === 'DEBRIEF_OPEN') {
        for (const [scopeKey, allScopeSlots] of scopes.entries()) {
          if (!state.teams[scopeKey]) continue; // Team scopes only

          const baseGateKey = makeGateKey(session.id, scopeKey);
          const gate = event.rollCallGates[baseGateKey] || {};
          if (gate.postDebriefConfirmedAt) continue;

          const actionableSlots = allScopeSlots
            .filter((s) => s.memberId !== actorId)
            .sort((a, b) => a.memberId.localeCompare(b.memberId));
          if (actionableSlots.length === 0) continue;

          const postAcc = computePostDebriefAccountability(state, event, session.id, scopeKey);
          if (!postAcc || !postAcc.accountableActorIds.includes(actorId)) continue;

          const unmarkedSlots = actionableSlots.filter((s) => s.status === 'UNMARKED');

          blockingGates.push({
            gateKey: `${baseGateKey}::POST_DEBRIEF`,
            eventId: event.id,
            eventName: event.name,
            sessionId: session.id,
            sessionLabel: session.label,
            scopeKey,
            phase: 'POST_DEBRIEF',
            tier: postAcc.tier,
            escalationReason: postAcc.reason,
            allMembers: actionableSlots.map((s) => ({ memberId: s.memberId, status: s.status })),
            unmarkedCount: unmarkedSlots.length,
            unmarkedMemberIds: unmarkedSlots.map((s) => s.memberId),
            canConfirm: unmarkedSlots.length === 0,
            canClose: false,
            canSnooze: false,
            remainingSnoozes: 0,
            snoozeUntilTs: 0,
            slaDeadlineTs: session.endTs + rules.leadTimePolicy.postEventCorrectionHours * HOUR_MS,
            eligibleDelegates: getEligibleRollCallDelegates(state, event.id, session.id, scopeKey, actorId, rules)
          });
        }
      }
    }
  }

  return {
    blockingGates,
    snoozedGates,
    debriefPrompts,
    staleNoticeAlerts
  };
}

/**
 * 4. CHAIN-OF-COMMAND SCOPED ROSTER VIEW (aligns with UX Flow Spec v2.2 Section 2.3 + Zero Dead Buttons)
 */
export function getScopedRosterView(state, eventId, sessionId, actorId, nowTs, rules) {
  const event = state.events[eventId];
  if (!event) return [];
  const session = event.sessions[sessionId];
  if (!session) return [];

  const actorRole = resolveActorRole(state, actorId, event);
  const actorMember = state.members[actorId] || null;
  const actorPresence = resolveActorPresence(state, event, sessionId, actorId);
  const timeWindow = resolveTimeWindow(event, session, nowTs, rules);

  const visibleSlots = [];
  for (const slot of Object.values(event.attendanceSlots)) {
    if (slot.sessionId !== sessionId || !slot.onDuty) continue;

    // Visibility governance (UX Spec v2.2 Section 2.3)
    if (actorRole === 'CO_LEAD') {
      const sameTeam = actorMember && slot.teamId === actorMember.teamId;
      const isLeader = slot.slotRole === 'CO_LEAD' || slot.slotRole === 'EVENT_LEAD';
      if (!sameTeam && !isLeader) continue; // Hide other teams' junior members
    } else if (actorRole === 'MEMBER') {
      const sameTeam = actorMember && slot.teamId === actorMember.teamId;
      const isEventLead = slot.slotRole === 'EVENT_LEAD';
      if (!sameTeam && !isEventLead) continue;
    }

    const scopeKey =
      slot.slotRole === 'EVENT_LEAD'
        ? '__EVENT_LEAD__'
        : slot.slotRole === 'CO_LEAD'
          ? '__LEADS__'
          : slot.teamId;

    const escalation = computeEffectiveEscalationTier(state, eventId, sessionId, scopeKey, nowTs, rules);
    const teamMatch =
      slot.memberId === actorId
        ? 'SELF'
        : actorMember && slot.teamId === actorMember.teamId
          ? 'SAME_TEAM'
          : 'OTHER_TEAM';

    const rbac = evaluateAttendanceRbac(
      {
        actorRole,
        targetRole: slot.slotRole,
        actorPresence,
        teamMatch,
        timeWindow,
        escalationState: escalation ? escalation.tier : 'TIER_0_OWN_LEAD'
      },
      rules
    );

    const m = state.members[slot.memberId];
    const sortRank =
      slot.slotRole === 'EVENT_LEAD'
        ? 2
        : slot.slotRole === 'CO_LEAD'
          ? m && m.coLeadRank === 1
            ? 3
            : 4
          : computeCoreStatus(state, slot.memberId, rules)?.isCore
            ? 5
            : 6;

    const postDebriefOpenForCoLead =
      rbac.code === 'CO_LEAD_POST_EVENT_CORRECTION' &&
      event.status === 'DEBRIEF_OPEN' &&
      !(event.rollCallGates[makeGateKey(sessionId, scopeKey)]?.postDebriefConfirmedAt);

    visibleSlots.push({
      ...slot,
      memberName: m ? m.name : slot.memberId,
      canMark: rbac.decision === 'ALLOW',
      requiresReason: rbac.requiresReason && !postDebriefOpenForCoLead,
      rbacCode: rbac.code,
      escalationTier: escalation ? escalation.tier : 'TIER_0_OWN_LEAD',
      sortRank
    });
  }

  visibleSlots.sort((a, b) => a.sortRank - b.sortRank || a.memberId.localeCompare(b.memberId));
  return visibleSlots;
}

/**
 * 5. UNIVERSAL AWARD MODEL, AWARDEE-SCRIPT LIVE SYNC & ENGINE-COMPUTED REPETITION / HANDOVER
 */
export function normalizeAwardee(raw, rules = null) {
  const cls = String(raw?.cls || '').trim();
  const name = String(raw?.name || '').trim();

  // Universal single `award` string (losslessly normalizes legacy { subject, level } fields)
  let award = typeof raw?.award === 'string' ? raw.award.trim() : '';
  if (!award) {
    const subj = String(raw?.subject || '').trim();
    const lvl = String(raw?.level || '').trim();
    if (subj && lvl && subj !== lvl) award = `${subj} · ${lvl}`;
    else award = lvl || subj || '';
  }

  // Strip legacy manual tags that are now 100% engine-computed (zero manual notes!)
  const patterns = rules?.awardModel?.autoStripManualNotePatterns || [
    '重複得獎',
    'Event Lead\\s*須先交接',
    '須先交接'
  ];
  let note = String(raw?.note || '').trim();
  if (note) {
    const rx = new RegExp(patterns.join('|'), 'g');
    note = note
      .replace(rx, '')
      .replace(/^[\s·,，、;；\-]+|[\s·,，、;；\-]+$/g, '')
      .trim();
  }

  return {
    id: raw?.id || `aw-${cls}-${name}`,
    cls,
    name,
    award,
    note,
    status: raw?.status || 'pending'
  };
}

export function normalizeAwardRounds(rounds, rules = null) {
  return (rounds || []).map((r) => ({
    id: r.id,
    title: r.title || r.id,
    leadIn: r.leadIn || '',
    note: r.note || '',
    awardees: (r.awardees || []).map((aw) => normalizeAwardee(aw, rules))
  }));
}

export function compileTeleprompterScript(event, state, rules = null) {
  const normalizedRounds = normalizeAwardRounds(event.awardRounds || [], rules);

  // Compute global repetition dynamically by normalized (cls, name) across ALL rounds
  const counts = new Map();
  for (const round of normalizedRounds) {
    for (const aw of round.awardees) {
      const key = normalizeNameKey(aw.cls, aw.name);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }

  // Identify Active Event Lead & on-duty CA staff dynamically
  const activeLeadMember = event.activeEventLeadId ? state.members[event.activeEventLeadId] : null;
  const activeLeadKey = activeLeadMember ? normalizeNameKey(activeLeadMember.cls, activeLeadMember.name) : null;

  const onDutyNames = new Map();
  for (const slot of Object.values(event.attendanceSlots || {})) {
    if (!slot.onDuty || isSlotUnavailableStatus(slot.status)) continue;
    const m = state.members[slot.memberId];
    if (m) {
      onDutyNames.set(normalizeNameKey(m.cls, m.name), {
        memberId: m.id,
        slotRole: slot.slotRole,
        name: m.name
      });
    }
  }
  if (activeLeadMember && activeLeadKey && !onDutyNames.has(activeLeadKey)) {
    onDutyNames.set(activeLeadKey, {
      memberId: activeLeadMember.id,
      slotRole: 'EVENT_LEAD',
      name: activeLeadMember.name
    });
  }

  const segments = [];
  if (event.script?.opening) {
    segments.push({ type: 'spoken', text: event.script.opening });
  }

  const duplicateAwardees = [];
  const onDutyAwardeeAlerts = [];
  const compiledRounds = [];

  for (const round of normalizedRounds) {
    const spokenAwardees = [];
    const autoStageNotes = [];
    const enrichedAwardees = [];

    for (const aw of round.awardees) {
      const key = normalizeNameKey(aw.cls, aw.name);
      const repeatCount = counts.get(key) || 1;
      const isRepeat = repeatCount > 1;
      if (isRepeat && !duplicateAwardees.some((d) => d.key === key)) {
        duplicateAwardees.push({ key, cls: aw.cls, name: aw.name, repeatCount });
      }

      const staffMatch = onDutyNames.get(key) || null;
      const isDeferred = aw.status === 'deferred';
      const isAbsent = aw.status === 'absent';
      const spokenInTeleprompter = !isDeferred && !isAbsent;
      const isActiveEventLeadAwardee = Boolean(activeLeadKey && key === activeLeadKey && spokenInTeleprompter);
      const isOnDutyStaffAwardee = Boolean(staffMatch && spokenInTeleprompter);

      if (isOnDutyStaffAwardee) {
        onDutyAwardeeAlerts.push({
          roundId: round.id,
          memberId: staffMatch.memberId,
          name: staffMatch.name,
          slotRole: staffMatch.slotRole,
          isActiveEventLead: isActiveEventLeadAwardee
        });
        if (isActiveEventLeadAwardee) {
          autoStageNotes.push(
            `Event Lead ${staffMatch.name} 上台領獎前須完成控場交接`
          );
        }
      }

      const enriched = {
        ...aw,
        repeatCount,
        isRepeat,
        isActiveEventLeadAwardee,
        isOnDutyStaffAwardee,
        staffMemberId: staffMatch ? staffMatch.memberId : null,
        staffSlotRole: staffMatch ? staffMatch.slotRole : null,
        isDeferred,
        isAbsent,
        spokenInTeleprompter
      };
      enrichedAwardees.push(enriched);

      // Exclude deferred or absent awardees from spoken lines automatically
      if (spokenInTeleprompter) {
        spokenAwardees.push({
          id: aw.id,
          cls: aw.cls,
          name: aw.name,
          award: aw.award,
          note: aw.note,
          repeatCount,
          isRepeat,
          isActiveEventLeadAwardee
        });
      }
    }

    compiledRounds.push({
      ...round,
      awardees: enrichedAwardees
    });

    for (const noteText of autoStageNotes) {
      segments.push({ type: 'stageNote', text: noteText, autoGenerated: true });
    }
    if (round.leadIn) {
      segments.push({ type: 'spoken', text: round.leadIn, roundId: round.id });
    }
    if (spokenAwardees.length > 0) {
      segments.push({ type: 'awardeeNames', roundId: round.id, awardees: spokenAwardees });
    }
  }

  for (const blk of event.script?.customBlocks || []) {
    segments.push({ ...blk });
  }

  if (event.script?.closing) {
    segments.push({ type: 'spoken', text: event.script.closing });
  }

  return {
    revision: event.script?.revision || 1,
    rounds: compiledRounds,
    segments,
    duplicateAwardees,
    onDutyAwardeeAlerts
  };
}

/**
 * 5B. STRICT LIFECYCLE-GATED DEBRIEF ACCESS QUERY
 * Enforces: Debrief MUST NEVER appear before an event starts (for ANY role).
 */
export function getDebriefAccess(state, eventId, actorId, nowTs, rules) {
  const event = state.events[eventId];
  if (!event) {
    return {
      visible: false,
      canSubmitSignOut: false,
      canSubmitCloseOut: false,
      canViewRecognitions: false,
      readOnly: false,
      reason: 'EVENT_NOT_FOUND'
    };
  }

  const actorRole = resolveActorRole(state, actorId, event);
  if (!actorRole) {
    return {
      visible: false,
      canSubmitSignOut: false,
      canSubmitCloseOut: false,
      canViewRecognitions: false,
      readOnly: false,
      reason: 'UNKNOWN_ACTOR'
    };
  }

  const sessions = Object.values(event.sessions || {});
  const eventStartTs = sessions.length > 0 ? Math.min(...sessions.map((s) => s.startTs)) : null;
  const eventEndTs = sessions.length > 0 ? Math.max(...sessions.map((s) => s.endTs)) : null;

  // Hard gate: BEFORE event starts -> hidden for ALL roles
  const isPreEventStatus =
    event.status === 'DRAFT' ||
    event.status === 'BRIEF_PENDING_REVIEW' ||
    event.status === 'CONFIRMED' ||
    event.status === 'CANCELLED';

  const isPostEventStatus =
    event.status === 'DEBRIEF_OPEN' ||
    event.status === 'CLOSED' ||
    event.status === 'ARCHIVED';

  if (isPreEventStatus) {
    return {
      visible: false,
      canSubmitSignOut: false,
      canSubmitCloseOut: false,
      canViewRecognitions: false,
      readOnly: false,
      reason: 'EVENT_NOT_STARTED'
    };
  }

  if (!isPostEventStatus && eventStartTs != null && nowTs < eventStartTs) {
    return {
      visible: false,
      canSubmitSignOut: false,
      canSubmitCloseOut: false,
      canViewRecognitions: false,
      readOnly: false,
      reason: 'EVENT_NOT_STARTED'
    };
  }

  const hasAttended = Object.values(event.attendanceSlots || {}).some(
    (s) => s.memberId === actorId && s.onDuty && isSlotAttendedStatus(s.status)
  );
  const readOnly = event.status === 'ARCHIVED';
  const postEventOrEnded = isPostEventStatus || (eventEndTs != null && nowTs >= eventEndTs);

  if (actorRole === 'MEMBER') {
    if (!hasAttended) {
      return {
        visible: false,
        canSubmitSignOut: false,
        canSubmitCloseOut: false,
        canViewRecognitions: false,
        readOnly: false,
        reason: 'MEMBER_NOT_ATTENDED'
      };
    }
    return {
      visible: true,
      canSubmitSignOut: !readOnly && event.status !== 'CLOSED',
      canSubmitCloseOut: false,
      canViewRecognitions: true,
      readOnly: readOnly || event.status === 'CLOSED',
      reason: 'ATTENDED_MEMBER_DEBRIEF_ACCESS'
    };
  }

  // Leaders & Teachers (CA_TEACHER, HOST_TEACHER, EVENT_LEAD, CO_LEAD)
  const isStudentLeader = actorRole === 'EVENT_LEAD' || actorRole === 'CO_LEAD';
  return {
    visible: true,
    canSubmitSignOut: isStudentLeader && hasAttended && !readOnly && event.status !== 'CLOSED',
    canSubmitCloseOut: !readOnly && (postEventOrEnded || event.status === 'LIVE'),
    canViewRecognitions: true,
    readOnly,
    reason: postEventOrEnded ? 'POST_EVENT_LEADER_ACCESS' : 'LIVE_EVENT_LEADER_ACCESS'
  };
}

/**
 * 5C. ACCOUNT PASSWORD & CREDENTIAL MANAGEMENT (ZERO-PLAINTEXT AUDIT GUARANTEE)
 */
export function computePasswordFingerprint(secret) {
  // Pure deterministic 64-bit-ish hex FNV-1a one-way fingerprint (zero Node crypto dependency)
  const str = `ca-2627-fp::${String(secret || '')}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `fp_${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export function deriveDemoPassword(accountCode, rotationCount = 0) {
  const code = String(accountCode || '').toUpperCase();
  if (!rotationCount) {
    return `CA-${code}-2627`;
  }
  const tag = computePasswordFingerprint(`${code}::r${rotationCount}`).slice(3, 7).toUpperCase();
  return `CA-${code}-R${rotationCount}-${tag}`;
}

export function evaluateCredentialRbac(ctx, rules) {
  const table = rules.rbac.credentialTable.rules;
  for (const rule of table) {
    let matched = true;
    for (const [key, allowedValues] of Object.entries(rule.when)) {
      if (!allowedValues.includes(ctx[key])) {
        matched = false;
        break;
      }
    }
    if (matched) {
      return {
        decision: rule.then.decision,
        requiresReason: Boolean(rule.then.requiresReason),
        code: rule.then.code,
        ruleId: rule.id
      };
    }
  }
  return {
    decision: 'DENY',
    requiresReason: false,
    code: 'DENY_UNAUTHORIZED_CREDENTIAL_ACCESS',
    ruleId: 'CR99_FALLBACK'
  };
}

export function isSameOperationalTeam(state, actorId, targetCode) {
  const actor = state.members?.[actorId];
  const target = state.members?.[targetCode];
  if (!actor || !target) return false;
  if (!actor.teamId || !target.teamId) return false;
  if (actor.teamId === '主席' || target.teamId === '主席') return false;
  return actor.teamId === target.teamId;
}

export function getCredentialPermissions(state, actorId, targetAccountCode, rules) {
  const actorRole = resolveActorRole(state, actorId, null);
  const targetMeta = state.credentials?.[targetAccountCode] || null;
  if (!actorRole || !targetMeta) {
    return {
      canCopy: false,
      canReset: false,
      canChangeOwn: false,
      copyRequiresReason: false,
      resetRequiresReason: false,
      copyCode: 'UNKNOWN_ACCOUNT',
      resetCode: 'UNKNOWN_ACCOUNT',
      credentialMeta: null
    };
  }

  const isSelf = actorId === targetAccountCode;
  const isSameTeam = isSameOperationalTeam(state, actorId, targetAccountCode);
  const base = {
    actorRole,
    targetAccountRole: targetMeta.targetRole,
    isSelf,
    isSameTeam
  };

  const copyEval = evaluateCredentialRbac({ ...base, credentialAction: 'COPY_ACCOUNT_CREDENTIAL' }, rules);
  const resetEval = evaluateCredentialRbac({ ...base, credentialAction: 'RESET_ACCOUNT_PASSWORD' }, rules);
  const ownEval = evaluateCredentialRbac({ ...base, credentialAction: 'CHANGE_OWN_PASSWORD' }, rules);

  return {
    canCopy: copyEval.decision === 'ALLOW',
    canReset: resetEval.decision === 'ALLOW',
    canChangeOwn: ownEval.decision === 'ALLOW',
    copyRequiresReason: copyEval.requiresReason,
    resetRequiresReason: resetEval.requiresReason,
    copyRuleId: copyEval.ruleId,
    resetRuleId: resetEval.ruleId,
    copyCode: copyEval.code,
    resetCode: resetEval.code,
    credentialMeta: clone(targetMeta)
  };
}

/**
 * 6. CARRYOVER NOTES & ANNUAL 4-KPI AGGREGATION
 */
export function getCarryoverNotesForEvent(state, eventId) {
  const event = state.events[eventId];
  if (!event) return [];
  return state.carryoverIssues.filter(
    (iss) =>
      iss.status === 'OPEN' &&
      iss.sourceEventId !== eventId &&
      (iss.category === event.category || iss.venue === event.venue || iss.track === event.track)
  );
}

export function computeAnnualKPIs(state, rules) {
  const activeMembers = Object.values(state.members).filter((m) => m.status !== 'ARCHIVED_INACTIVE');
  const closedEvents = Object.values(state.events).filter(
    (e) => e.status === 'CLOSED' || e.status === 'ARCHIVED' || e.status === 'DEBRIEF_OPEN'
  );

  const eventsWithRecognition = closedEvents.filter((e) =>
    Object.values(e.debrief.signOuts).some((s) => Boolean(s.nomineeId))
  ).length;

  const campusTourMembers = activeMembers.filter((m) => m.campusTour).length;
  const growthImprovedMembers = activeMembers.filter((m) => m.growthLogged).length;
  const leadersCoordination = activeMembers
    .filter((m) => m.isChair || m.isCoLead)
    .map((m) => ({ memberId: m.id, name: m.name, ledEventCount: m.ledEventCount }));

  return {
    totalActiveMembers: activeMembers.length,
    totalEvaluatedEvents: closedEvents.length,
    kpi1_eventRecognitionRate:
      closedEvents.length > 0 ? eventsWithRecognition / closedEvents.length : 1,
    kpi2_campusTourRate: activeMembers.length > 0 ? campusTourMembers / activeMembers.length : 0,
    kpi3_growthImprovementRate:
      activeMembers.length > 0 ? growthImprovedMembers / activeMembers.length : 0,
    kpi3_meets60PercentTarget:
      activeMembers.length > 0 ? growthImprovedMembers / activeMembers.length >= 0.6 : false,
    kpi4_leadersCoordination: leadersCoordination,
    cleanupQueueMemberIds: activeMembers
      .filter((m) => m.stats.consecutiveNoShow >= rules.coreEligibilityRules.inactivityNoShowCleanupThreshold)
      .map((m) => m.id)
  };
}

/**
 * Generate Deputy 5-Line Quick Card payload (Proposal Part 2.3.3 — 暫代領袖五行卡)
 */
export function buildDeputyQuickCard(state, eventId, nowTs, rules) {
  const event = state.events[eventId];
  if (!event) return null;
  const activeCaTeachers = getActiveCaTeachers(state, event);
  const coLeads = Object.values(event.attendanceSlots)
    .filter((s) => s.onDuty && s.slotRole === 'CO_LEAD' && !isSlotUnavailableStatus(s.status))
    .map((s) => s.memberId);
  const unmarkedCount = Object.values(event.attendanceSlots).filter(
    (s) => s.onDuty && s.status === 'UNMARKED'
  ).length;

  return {
    whoReportsToYou: [...new Set(coLeads)],
    whenToCallTeacher: '凡涉學生安全、校規衝突、嘉賓行程突變或跨區人手缺口，即時聯絡當值 CA 老師',
    emergencyContacts: activeCaTeachers,
    currentUnmarkedCount: unmarkedCount,
    authoritySummary: event.brief?.authority || '',
    generatedAt: nowTs
  };
}

/**
 * Pure Event-Sourcing Reducer: applies ONE immutable AuditEvent to produce the next state.
 * Used identically by dispatch() AND projectStateFromLedger().
 */
export function applyAuditEvent(prevState, auditEvent, rules) {
  const state = clone(prevState);
  state.meta.seq = Math.max(state.meta.seq, auditEvent.seq);
  if (auditEvent.ts > state.meta.lastClockTs) {
    state.meta.lastClockTs = auditEvent.ts;
  }

  const p = auditEvent.payload || {};

  switch (auditEvent.action) {
    case 'EVENT_CREATED': {
      state.events[p.event.id] = clone(p.event);
      break;
    }

    case 'EVENT_UPDATED': {
      const ev = state.events[p.eventId];
      if (!ev) break;
      Object.assign(ev, clone(p.patch));
      if (p.noticeStale) ev.notice.stale = true;
      break;
    }

    case 'EVENT_TRANSITIONED': {
      const ev = state.events[p.eventId];
      if (!ev) break;
      ev.status = p.toStatus;
      if (p.toStatus === 'CLOSED' && ev.activeEventLeadId && state.members[ev.activeEventLeadId]) {
        state.members[ev.activeEventLeadId].ledEventCount += 1;
      }
      break;
    }

    case 'BRIEF_EDITED_AND_INVALIDATED': {
      const ev = state.events[p.eventId];
      if (!ev) break;
      ev.brief = clone(p.afterBrief);
      ev.briefVersion += 1;
      ev.briefApproved = false;
      ev.briefApprovedBy = null;
      ev.briefApprovedAt = null;
      ev.pendingReconfirmActors = [...(p.affectedActorIds || [])];
      if (p.invalidatesNotice) {
        ev.notice.stale = true;
      }
      if (ev.status === 'CONFIRMED') {
        ev.status = 'BRIEF_PENDING_REVIEW';
      }
      break;
    }

    case 'BRIEF_CONFIRMED': {
      const ev = state.events[p.eventId];
      if (!ev) break;
      ev.briefApproved = true;
      ev.briefApprovedBy = auditEvent.actorId;
      ev.briefApprovedAt = auditEvent.ts;
      ev.pendingReconfirmActors = [];
      break;
    }

    case 'ROTATION_ASSIGNED':
    case 'ROTATION_OVERRIDDEN': {
      const ev = state.events[p.eventId];
      if (!ev) break;
      if (p.teamId && !ev.scheduledTeamIds.includes(p.teamId)) {
        ev.scheduledTeamIds.push(p.teamId);
      }
      if (p.isCoreDispatch) {
        ev.isCoreDispatch = true;
      } else if (p.teamId && state.teams[p.teamId]) {
        state.teams[p.teamId].standardRotationCount += 1;
        state.teams[p.teamId].lastServedTs = Math.max(state.teams[p.teamId].lastServedTs || 0, p.sessionStartTs || auditEvent.ts);
      }
      for (const slot of p.slots || []) {
        ev.attendanceSlots[slot.slotKey] = clone(slot);
      }
      ev.notice.stale = true;
      break;
    }

    case 'ROSTER_MEMBER_ADDED': {
      const ev = state.events[p.eventId];
      if (!ev) break;
      ev.attendanceSlots[p.slot.slotKey] = clone(p.slot);
      if (p.slot.teamId && !ev.scheduledTeamIds.includes(p.slot.teamId)) {
        ev.scheduledTeamIds.push(p.slot.teamId);
      }
      break;
    }

    case 'ROSTER_MEMBER_TOGGLED': {
      const ev = state.events[p.eventId];
      if (!ev || !ev.attendanceSlots[p.slotKey]) break;
      ev.attendanceSlots[p.slotKey].onDuty = p.onDuty;
      if (p.dutyLabel !== undefined) {
        ev.attendanceSlots[p.slotKey].dutyLabel = p.dutyLabel;
      }
      break;
    }

    case 'ATTENDANCE_MARKED':
    case 'TEACHER_POST_ARCHIVE_AMENDMENT': {
      const ev = state.events[p.eventId];
      if (!ev) break;
      const slot = ev.attendanceSlots[p.slotKey];
      if (!slot) break;
      const oldStatus = slot.status;
      const newStatus = p.newStatus;
      slot.status = newStatus;
      slot.markedBy = auditEvent.actorId;
      slot.markedAt = auditEvent.ts;
      slot.lastReason = auditEvent.reason || '';

      // Update member statistics deterministically (handle reversals cleanly!)
      const m = state.members[slot.memberId];
      if (m && oldStatus !== newStatus) {
        // Revert old status effect
        if (oldStatus === 'ATTENDED') m.stats.attended = Math.max(0, m.stats.attended - 1);
        if (oldStatus === 'COVERING') m.stats.covering = Math.max(0, m.stats.covering - 1);
        if (oldStatus === 'ABSENT_UNEXCUSED') {
          m.stats.unexcusedAbsences = Math.max(0, m.stats.unexcusedAbsences - 1);
          m.stats.consecutiveNoShow = Math.max(0, m.stats.consecutiveNoShow - 1);
        }
        if (oldStatus === 'ATTENDED' || oldStatus === 'COVERING') {
          if (slot.isPoolSlot) m.stats.poolShifts = Math.max(0, m.stats.poolShifts - 1);
          if (slot.isCorePost) m.stats.coreDispatches = Math.max(0, m.stats.coreDispatches - 1);
        }

        // Apply new status effect
        if (newStatus === 'ATTENDED') {
          m.stats.attended += 1;
          m.stats.consecutiveNoShow = 0;
          if (m.status === 'CLEANUP_FLAGGED') m.status = 'ACTIVE';
          if (m.stats.unexcusedAbsences > 0) m.stats.rehabOnTimeStreak += 1;
          m.stats.lastDutyTs = Math.max(m.stats.lastDutyTs, ev.sessions[slot.sessionId]?.startTs || auditEvent.ts);
        } else if (newStatus === 'COVERING') {
          m.stats.covering += 1;
          m.stats.consecutiveNoShow = 0;
          if (m.status === 'CLEANUP_FLAGGED') m.status = 'ACTIVE';
          if (m.stats.unexcusedAbsences > 0) m.stats.rehabOnTimeStreak += 1;
          m.stats.lastDutyTs = Math.max(m.stats.lastDutyTs, ev.sessions[slot.sessionId]?.startTs || auditEvent.ts);
        } else if (newStatus === 'ABSENT_UNEXCUSED') {
          m.stats.unexcusedAbsences += 1;
          m.stats.consecutiveNoShow += 1;
          m.stats.rehabOnTimeStreak = 0;
        }
        if (newStatus === 'ATTENDED' || newStatus === 'COVERING') {
          if (slot.isPoolSlot) m.stats.poolShifts += 1;
          if (slot.isCorePost) m.stats.coreDispatches += 1;
        }
      }
      break;
    }

    case 'LEAVE_REPORTED': {
      const ev = state.events[p.eventId];
      if (!ev) break;
      const slot = ev.attendanceSlots[p.slotKey];
      if (!slot) break;
      slot.status = p.classifiedStatus;
      slot.leaveCategory = p.category;
      slot.leaveNoticeLeadHours = p.leadTimeHours;
      slot.markedBy = auditEvent.actorId;
      slot.markedAt = auditEvent.ts;
      slot.lastReason = auditEvent.reason || '';

      // Loophole #36 Closure: Free Pool seat immediately so another volunteer can fill the gap
      if (slot.isPoolSlot && slot.zoneId) {
        const zone = ev.sessions[slot.sessionId]?.zones?.[slot.zoneId];
        if (zone) {
          zone.claimedMemberIds = zone.claimedMemberIds.filter((id) => id !== slot.memberId);
        }
      }

      const m = state.members[slot.memberId];
      if (m) {
        // Active communication via formal leave proves member is not a silent ghost
        m.stats.consecutiveNoShow = 0;
        if (m.status === 'CLEANUP_FLAGGED') m.status = 'ACTIVE';
        if (p.incrementCareWatch) {
          m.stats.sickLeavesInTerm += 1;
        }
      }
      break;
    }

    case 'CONTACT_AUTO_REASSIGNED': {
      const ev = state.events[p.eventId];
      if (!ev) break;
      ev.notice.onSiteContactId = p.newContactId;
      ev.notice.stale = true;
      break;
    }

    case 'ROLL_CALL_DELEGATED': {
      const ev = state.events[p.eventId];
      if (!ev) break;
      const existing = ev.rollCallGates[p.gateKey] || {
        gateKey: p.gateKey,
        sessionId: p.sessionId,
        scopeKey: p.scopeKey,
        state: 'OPEN_BLOCKING',
        snoozeCount: 0,
        snoozeUntilTs: 0,
        delegatedToId: null
      };
      if (p.phase === 'POST_DEBRIEF') {
        ev.rollCallGates[p.gateKey] = {
          ...existing,
          postDebriefDelegatedToId: p.delegateToId,
          postDebriefDelegatedByRole: auditEvent.effectiveRole
        };
      } else {
        ev.rollCallGates[p.gateKey] = {
          ...existing,
          delegatedToId: p.delegateToId,
          delegatedByRole: auditEvent.effectiveRole,
          snoozeUntilTs: 0
        };
      }
      break;
    }

    case 'ROLL_CALL_CONFIRMED': {
      const ev = state.events[p.eventId];
      if (!ev) break;
      const existing = ev.rollCallGates[p.gateKey] || {
        gateKey: p.gateKey,
        sessionId: p.sessionId,
        scopeKey: p.scopeKey,
        snoozeCount: 0,
        snoozeUntilTs: 0,
        delegatedToId: null
      };
      ev.rollCallGates[p.gateKey] = {
        ...existing,
        state: 'COMPLETED',
        confirmedAt: auditEvent.ts,
        confirmedBy: auditEvent.actorId
      };
      break;
    }

    case 'POST_DEBRIEF_ROLL_CALL_CONFIRMED': {
      const ev = state.events[p.eventId];
      if (!ev) break;
      const existing = ev.rollCallGates[p.gateKey] || {
        gateKey: p.gateKey,
        sessionId: p.sessionId,
        scopeKey: p.scopeKey,
        state: 'COMPLETED',
        snoozeCount: 0,
        snoozeUntilTs: 0,
        delegatedToId: null
      };
      ev.rollCallGates[p.gateKey] = {
        ...existing,
        postDebriefConfirmedAt: auditEvent.ts,
        postDebriefConfirmedBy: auditEvent.actorId
      };
      break;
    }

    case 'ROLL_CALL_SLA_BREACHED': {
      const ev = state.events[p.eventId];
      if (!ev) break;
      const existing = ev.rollCallGates[p.gateKey] || {
        gateKey: p.gateKey,
        sessionId: p.sessionId,
        scopeKey: p.scopeKey,
        snoozeCount: 0,
        snoozeUntilTs: 0,
        delegatedToId: null
      };
      ev.rollCallGates[p.gateKey] = {
        ...existing,
        state: p.tier === 'TIER_3_CA_TEACHER' ? 'ESCALATED_T3' : 'ESCALATED_T2',
        snoozeUntilTs: 0,
        slaT2BreachedAt: p.tier === 'TIER_2_EVENT_LEAD' ? auditEvent.ts : existing.slaT2BreachedAt,
        slaT3BreachedAt: p.tier === 'TIER_3_CA_TEACHER' ? auditEvent.ts : existing.slaT3BreachedAt
      };
      break;
    }

    case 'ESCALATION_TRIGGERED': {
      const ev = state.events[p.eventId];
      if (!ev) break;
      const existing = ev.rollCallGates[p.gateKey] || {
        gateKey: p.gateKey,
        sessionId: p.sessionId,
        scopeKey: p.scopeKey,
        snoozeCount: 0,
        snoozeUntilTs: 0,
        delegatedToId: null
      };
      ev.rollCallGates[p.gateKey] = {
        ...existing,
        state: p.tier === 'TIER_3_CA_TEACHER' ? 'ESCALATED_T3' : p.tier === 'TIER_2_EVENT_LEAD' ? 'ESCALATED_T2' : 'OPEN_BLOCKING'
      };
      break;
    }

    case 'HANDOVER_INITIATED': {
      const ev = state.events[p.eventId];
      if (!ev) break;
      ev.handover = {
        ...ev.handover,
        state: 'PENDING_ACCEPTANCE',
        pendingDelegateId: p.delegateId,
        initiatedAt: auditEvent.ts,
        reason: auditEvent.reason || '',
        deputyQuickCard: clone(p.deputyQuickCard)
      };
      break;
    }

    case 'HANDOVER_ACCEPTED': {
      const ev = state.events[p.eventId];
      if (!ev) break;
      ev.activeEventLeadId = p.delegateId;
      ev.handover = {
        ...ev.handover,
        state: 'ACTIVE_DELEGATED',
        pendingDelegateId: null,
        activeDelegateId: p.delegateId,
        acceptedAt: auditEvent.ts
      };
      break;
    }

    case 'HANDOVER_REJECTED': {
      const ev = state.events[p.eventId];
      if (!ev) break;
      ev.handover = {
        ...ev.handover,
        state: 'NONE',
        pendingDelegateId: null
      };
      break;
    }

    case 'HANDOVER_RETURNED': {
      const ev = state.events[p.eventId];
      if (!ev) break;
      ev.activeEventLeadId = ev.originalEventLeadId;
      ev.handover = {
        ...ev.handover,
        state: 'RETURNED',
        pendingDelegateId: null,
        activeDelegateId: null
      };
      break;
    }

    case 'TEACHER_TAKEOVER': {
      const ev = state.events[p.eventId];
      if (!ev) break;
      ev.activeEventLeadId = p.newLeadId;
      ev.handover = {
        ...ev.handover,
        state: 'ACTIVE_DELEGATED',
        pendingDelegateId: null,
        activeDelegateId: p.newLeadId,
        acceptedAt: auditEvent.ts,
        reason: auditEvent.reason || ''
      };
      break;
    }

    case 'POOL_SHIFT_CLAIMED': {
      const ev = state.events[p.eventId];
      if (!ev) break;
      const zone = ev.sessions[p.sessionId]?.zones?.[p.zoneId];
      if (zone && !zone.claimedMemberIds.includes(p.memberId)) {
        zone.claimedMemberIds.push(p.memberId);
      }
      ev.attendanceSlots[p.slot.slotKey] = clone(p.slot);
      break;
    }

    case 'POOL_SHIFT_DROPPED': {
      const ev = state.events[p.eventId];
      if (!ev) break;
      const zone = ev.sessions[p.sessionId]?.zones?.[p.zoneId];
      if (zone) {
        zone.claimedMemberIds = zone.claimedMemberIds.filter((id) => id !== p.memberId);
      }
      if (p.lateDrop && state.members[p.memberId]) {
        state.members[p.memberId].stats.lateDropsInTerm += 1;
      }
      if (ev.attendanceSlots[p.slotKey]) {
        ev.attendanceSlots[p.slotKey].onDuty = false;
        ev.attendanceSlots[p.slotKey].status = p.classifiedStatus;
      }
      break;
    }

    case 'AWARDEE_UPDATED': {
      const ev = state.events[p.eventId];
      if (!ev) break;
      ev.awardRounds = clone(p.awardRounds);
      ev.script.revision = (ev.script.revision || 1) + 1;
      break;
    }

    case 'SCRIPT_SYNCED': {
      const ev = state.events[p.eventId];
      if (!ev) break;
      ev.script = {
        ...ev.script,
        ...clone(p.scriptPatch),
        revision: (ev.script.revision || 1) + 1
      };
      break;
    }

    case 'NOTICE_PUBLISHED': {
      const ev = state.events[p.eventId];
      if (!ev) break;
      ev.notice = {
        ...ev.notice,
        ...clone(p.noticeFields),
        publishedAt: auditEvent.ts,
        stale: false,
        lastHash: p.hash
      };
      break;
    }

    case 'DEBRIEF_SIGN_OUT_SUBMITTED': {
      const ev = state.events[p.eventId];
      if (!ev) break;
      ev.debrief.signOuts[auditEvent.actorId] = clone(p.signOut);
      const m = state.members[auditEvent.actorId];
      if (m && (p.signOut.skills || []).length > 0) {
        m.growthLogged = true;
      }
      break;
    }

    case 'DEBRIEF_CLOSE_OUT_SUBMITTED': {
      const ev = state.events[p.eventId];
      if (!ev) break;
      ev.debrief.closeOuts.push(clone(p.closeOut));
      break;
    }

    case 'CARRYOVER_CREATED': {
      state.carryoverIssues.push(clone(p.issue));
      break;
    }

    case 'CARRYOVER_RESOLVED': {
      const iss = state.carryoverIssues.find((i) => i.id === p.issueId);
      if (iss) {
        iss.status = 'RESOLVED';
        iss.resolvedByEventId = p.resolvedByEventId || null;
        iss.resolvedAt = auditEvent.ts;
      }
      break;
    }

    case 'CORE_OVERRIDDEN': {
      const m = state.members[p.memberId];
      if (!m) break;
      m.coreOverride = p.override ? clone(p.override) : null;
      break;
    }

    case 'MEMBER_CLEANUP_FLAGGED': {
      const m = state.members[p.memberId];
      if (m && m.status === 'ACTIVE') m.status = 'CLEANUP_FLAGGED';
      break;
    }

    case 'MEMBER_ARCHIVED': {
      const m = state.members[p.memberId];
      if (m) m.status = 'ARCHIVED_INACTIVE';
      break;
    }

    case 'CREDENTIAL_COPIED': {
      // Pure read-audit event; no credential mutation
      break;
    }

    case 'CREDENTIAL_PASSWORD_RESET': {
      const cred = state.credentials?.[p.targetAccountCode];
      if (cred) {
        cred.rotationCount = p.rotationCount;
        cred.lastRotatedTs = auditEvent.ts;
        cred.mustChangeOnNextLogin = true;
        cred.passwordFingerprint = p.passwordFingerprint;
        cred.isCustomPassword = false;
      }
      break;
    }

    case 'CREDENTIAL_OWN_PASSWORD_CHANGED': {
      const cred = state.credentials?.[p.targetAccountCode];
      if (cred) {
        cred.rotationCount = p.rotationCount;
        cred.lastRotatedTs = auditEvent.ts;
        cred.mustChangeOnNextLogin = false;
        cred.passwordFingerprint = p.passwordFingerprint;
        cred.isCustomPassword = true;
      }
      break;
    }

    default:
      break;
  }

  state.auditLog.push(clone(auditEvent));
  return state;
}

/**
 * Deterministically reconstruct entire state from seedState + append-only auditLog.
 */
export function projectStateFromLedger(seedState, auditLog, rules) {
  let current = clone(seedState);
  current.auditLog = [];
  for (const evt of auditLog) {
    current = applyAuditEvent(current, evt, rules);
  }
  return current;
}

function makeAuditEvent(state, seqOffset, { ts, actorId, effectiveRole, action, targetId, before, after, payload, reason = '', trigger = 'USER_ACTION' }) {
  const seq = state.meta.seq + seqOffset;
  return {
    id: `aud-${seq}`,
    seq,
    ts,
    actorId,
    effectiveRole,
    action,
    targetId,
    before,
    after,
    payload,
    reason,
    trigger
  };
}

function applyBatch(state, auditEvents, rules) {
  let next = state;
  for (const evt of auditEvents) {
    if (!rules.auditEventTaxonomy.includes(evt.action)) {
      throw new Error(`Invalid audit action outside taxonomy: ${evt.action}`);
    }
    next = applyAuditEvent(next, evt, rules);
  }
  return { ok: true, state: next, events: auditEvents, error: null };
}

function fail(state, code, message, ruleId = null) {
  return { ok: false, state, events: [], error: { code, message, ruleId } };
}

function findAutoReplacementContact(state, event, leavingMemberId) {
  // Prefer partner co-lead of same team, else active Event Lead, else first active CA Teacher
  const leavingMember = state.members[leavingMemberId];
  if (leavingMember && leavingMember.teamId && state.teams[leavingMember.teamId]) {
    const team = state.teams[leavingMember.teamId];
    for (const lid of team.leadIds || []) {
      if (lid !== leavingMemberId && resolveActorPresence(state, event, null, lid) === 'ACTIVE_PRESENT') {
        return lid;
      }
    }
  }
  if (
    event.activeEventLeadId &&
    event.activeEventLeadId !== leavingMemberId &&
    resolveActorPresence(state, event, null, event.activeEventLeadId) === 'ACTIVE_PRESENT'
  ) {
    return event.activeEventLeadId;
  }
  const teachers = getActiveCaTeachers(state, event);
  return teachers[0] || null;
}

/**
 * Single Atomic Command Gateway: validates RBAC & domain invariants, emits immutable AuditEvent(s),
 * and projects next state via applyAuditEvent().
 */
export function dispatch(state, command, rules) {
  const { type, actorId, nowTs = state.meta.lastClockTs, reason = '' } = command;
  if (!type) return fail(state, 'MISSING_COMMAND_TYPE', 'Command type is required');
  if (typeof nowTs === 'number' && nowTs < state.meta.lastClockTs) {
    return fail(
      state,
      'CLOCK_REGRESSION_REJECTED',
      `Command timestamp ${nowTs} precedes last committed ledger timestamp ${state.meta.lastClockTs}`
    );
  }

  const event = command.eventId ? state.events[command.eventId] : null;
  const actorRole = actorId === 'SYSTEM' ? 'SYSTEM' : resolveActorRole(state, actorId, event);
  if (!actorRole) return fail(state, 'UNKNOWN_ACTOR', `Actor ${actorId} does not exist`);

  // Validate teacher code format helper
  const teacherRegex = new RegExp(rules.constants.teacherCodePattern);

  switch (type) {
    case 'CREATE_EVENT': {
      const perm = evaluateActionRbac(actorRole, 'CREATE_EVENT', rules);
      if (perm.decision !== 'ALLOW') return fail(state, perm.code, 'Not authorised to create event');

      const evInput = command.event;
      if (!evInput || !evInput.id || !evInput.name) {
        return fail(state, 'INVALID_EVENT_PAYLOAD', 'Event id and name are required');
      }
      if (state.events[evInput.id]) {
        return fail(state, 'DUPLICATE_EVENT_ID', `Event ${evInput.id} already exists`);
      }
      if (!rules.constants.tracks.includes(evInput.track)) {
        return fail(state, 'INVALID_TRACK', 'Track must be Standard or Special');
      }

      const teacherCodes = evInput.teacherCodes || [];
      for (const tc of teacherCodes) {
        if (!teacherRegex.test(tc)) {
          return fail(state, 'INVALID_TEACHER_CODE', `Teacher code ${tc} fails pattern`);
        }
      }
      const caTeacherCount = teacherCodes.filter((c) => state.teachers[c]?.isCaTeacher).length;
      if (caTeacherCount < rules.constants.minCaTeachersPerEvent) {
        return fail(state, 'MISSING_CA_TEACHER', 'At least 1 CA Teacher is required per event');
      }

      const leadTimeDays =
        typeof evInput.leadTimeSchoolDays === 'number' ? evInput.leadTimeSchoolDays : 7;
      const basicSupportOnly = leadTimeDays < rules.leadTimePolicy.basicSupportThresholdSchoolDays;

      const leadId = evInput.eventLeadId || (state.members[actorId] ? actorId : Object.values(state.members).find((m) => m.isChair)?.id);

      const newEvent = {
        id: evInput.id,
        name: evInput.name,
        category: evInput.category || evInput.track,
        track: evInput.track,
        status: 'DRAFT',
        leadTimeSchoolDays: leadTimeDays,
        basicSupportOnly,
        dateIso: evInput.dateIso || '',
        endDateIso: evInput.endDateIso || evInput.dateIso || '',
        venue: evInput.venue || '',
        originalEventLeadId: leadId,
        activeEventLeadId: leadId,
        handover: {
          state: 'NONE',
          pendingDelegateId: null,
          activeDelegateId: null,
          initiatedAt: null,
          acceptedAt: null,
          reason: '',
          deputyQuickCard: null
        },
        teacherCodes: [...teacherCodes],
        absentTeacherCodes: [],
        brief: clone(
          evInput.brief || {
            timeVenue: '',
            scale: '',
            staffEquip: '',
            authority: '',
            contingency: '',
            contact: ''
          }
        ),
        briefVersion: 1,
        briefApproved: false,
        briefApprovedBy: null,
        briefApprovedAt: null,
        pendingReconfirmActors: [],
        notice: {
          assemblyTime: evInput.notice?.assemblyTime || '',
          venue: evInput.notice?.venue || evInput.venue || '',
          onSiteContactId: evInput.notice?.onSiteContactId || leadId || '',
          publishedAt: null,
          stale: false,
          lastHash: ''
        },
        sessions: clone(evInput.sessions || {}),
        scheduledTeamIds: [...(evInput.scheduledTeamIds || [])],
        isCoreDispatch: Boolean(evInput.isCoreDispatch),
        attendanceSlots: clone(evInput.attendanceSlots || {}),
        rollCallGates: {},
        awardRounds: normalizeAwardRounds(evInput.awardRounds || [], rules),
        script: clone(evInput.script || { opening: '', closing: '', customBlocks: [], revision: 1 }),
        debrief: { signOuts: {}, closeOuts: [], hostTeacherFeedback: null }
      };

      const evt = makeAuditEvent(state, 1, {
        ts: nowTs,
        actorId,
        effectiveRole: actorRole,
        action: 'EVENT_CREATED',
        targetId: newEvent.id,
        before: null,
        after: { id: newEvent.id, status: newEvent.status, basicSupportOnly },
        payload: { event: newEvent },
        reason
      });
      return applyBatch(state, [evt], rules);
    }

    case 'UPDATE_EVENT': {
      if (!event) return fail(state, 'EVENT_NOT_FOUND', 'Event not found');
      const perm = evaluateActionRbac(actorRole, 'EDIT_EVENT', rules);
      if (perm.decision !== 'ALLOW') return fail(state, perm.code, 'Not authorised to edit event');
      if (event.status === 'ARCHIVED' || event.status === 'CANCELLED') {
        return fail(state, 'EVENT_IMMUTABLE', 'Cannot edit archived or cancelled event');
      }

      const patch = clone(command.patch || {});
      if (patch.teacherCodes) {
        for (const tc of patch.teacherCodes) {
          if (!teacherRegex.test(tc)) {
            return fail(state, 'INVALID_TEACHER_CODE', `Teacher code ${tc} invalid`);
          }
        }
        const caCount = patch.teacherCodes.filter((c) => state.teachers[c]?.isCaTeacher).length;
        if (caCount < rules.constants.minCaTeachersPerEvent) {
          return fail(state, 'CANNOT_REMOVE_LAST_CA_TEACHER', 'Event must retain at least 1 CA Teacher');
        }
      }

      const noticeStale = Boolean(
        (patch.venue && patch.venue !== event.venue) ||
          (patch.dateIso && patch.dateIso !== event.dateIso)
      );

      const evt = makeAuditEvent(state, 1, {
        ts: nowTs,
        actorId,
        effectiveRole: actorRole,
        action: 'EVENT_UPDATED',
        targetId: event.id,
        before: { venue: event.venue, teacherCodes: event.teacherCodes },
        after: patch,
        payload: { eventId: event.id, patch, noticeStale },
        reason
      });
      return applyBatch(state, [evt], rules);
    }

    case 'TRANSITION_EVENT': {
      if (!event) return fail(state, 'EVENT_NOT_FOUND', 'Event not found');
      if (actorRole !== 'SYSTEM' && actorRole !== 'EVENT_LEAD' && actorRole !== 'CA_TEACHER') {
        return fail(state, 'FORBIDDEN_TRANSITION', 'Only Event Lead or CA Teacher may transition event');
      }
      const toStatus = command.toStatus;
      const allowedNext = rules.statecharts.eventLifecycle.states[event.status]?.transitions || [];
      if (!allowedNext.includes(toStatus)) {
        return fail(
          state,
          'INVALID_STATE_TRANSITION',
          `Cannot transition event from ${event.status} to ${toStatus}`
        );
      }

      // Transition guards
      if (toStatus === 'CONFIRMED') {
        if (!event.briefApproved) {
          return fail(state, 'GUARD_BRIEF_NOT_APPROVED', 'Brief must be confirmed by a teacher before CONFIRMED');
        }
        if (getActiveCaTeachers(state, event).length < rules.constants.minCaTeachersPerEvent) {
          return fail(state, 'GUARD_NO_ACTIVE_CA_TEACHER', 'Event requires at least 1 active CA Teacher');
        }
      }

      if (toStatus === 'CLOSED') {
        const unmarked = Object.values(event.attendanceSlots).filter(
          (s) => s.onDuty && s.status === 'UNMARKED'
        );
        if (unmarked.length > 0) {
          return fail(
            state,
            'GUARD_UNMARKED_ATTENDANCE_REMAINS',
            `Cannot close event while ${unmarked.length} attendance slot(s) remain UNMARKED`
          );
        }
      }

      if (toStatus === 'ARCHIVED') {
        const perm = evaluateActionRbac(actorRole === 'SYSTEM' ? 'CA_TEACHER' : actorRole, 'ARCHIVE_EVENT', rules);
        if (perm.decision !== 'ALLOW') return fail(state, perm.code, 'Cannot archive event');
      }

      const evt = makeAuditEvent(state, 1, {
        ts: nowTs,
        actorId,
        effectiveRole: actorRole,
        action: 'EVENT_TRANSITIONED',
        targetId: event.id,
        before: { status: event.status },
        after: { status: toStatus },
        payload: { eventId: event.id, toStatus },
        reason,
        trigger: actorRole === 'SYSTEM' ? 'CLOCK_TICK' : 'USER_ACTION'
      });
      return applyBatch(state, [evt], rules);
    }

    case 'EDIT_BRIEF': {
      if (!event) return fail(state, 'EVENT_NOT_FOUND', 'Event not found');
      const perm = evaluateActionRbac(actorRole, 'EDIT_BRIEF', rules);
      if (perm.decision !== 'ALLOW') return fail(state, perm.code, 'Not authorised to edit Brief');
      if (event.status === 'ARCHIVED' || event.status === 'CANCELLED') {
        return fail(state, 'EVENT_IMMUTABLE', 'Cannot edit Brief of archived/cancelled event');
      }

      const afterBrief = { ...event.brief, ...(command.briefPatch || {}) };
      const changedFields = Object.keys(afterBrief).filter((k) => afterBrief[k] !== event.brief[k]);
      if (changedFields.length === 0) {
        return fail(state, 'NO_BRIEF_CHANGES', 'No Brief fields changed');
      }

      // Compute ONLY affected actors based on briefInvalidationMap
      const affectedSet = new Set();
      let invalidatesNotice = false;
      for (const field of changedFields) {
        const rule = rules.briefInvalidationMap[field];
        if (!rule) continue;
        if (rule.invalidatesNotice) invalidatesNotice = true;
        for (const target of rule.notifyTargets) {
          if (target === 'CA_TEACHERS') {
            for (const c of event.teacherCodes) if (state.teachers[c]?.isCaTeacher) affectedSet.add(c);
          } else if (target === 'HOST_TEACHERS') {
            for (const c of event.teacherCodes) if (state.teachers[c] && !state.teachers[c].isCaTeacher) affectedSet.add(c);
          } else if (target === 'EVENT_LEAD' && event.activeEventLeadId) {
            affectedSet.add(event.activeEventLeadId);
          } else if (target === 'CO_LEADS' || target === 'ALL_SCHEDULED_TEAMS') {
            for (const tid of event.scheduledTeamIds) {
              const t = state.teams[tid];
              if (t) for (const lid of t.leadIds) affectedSet.add(lid);
            }
          } else if (target === 'AFFECTED_TEAMS') {
            const teamsToFlag = command.affectedTeamIds && command.affectedTeamIds.length > 0
              ? command.affectedTeamIds
              : event.scheduledTeamIds;
            for (const tid of teamsToFlag) {
              const t = state.teams[tid];
              if (t) for (const lid of t.leadIds) affectedSet.add(lid);
            }
          }
        }
      }
      affectedSet.delete(actorId); // Don't nag the author who just edited

      const evt = makeAuditEvent(state, 1, {
        ts: nowTs,
        actorId,
        effectiveRole: actorRole,
        action: 'BRIEF_EDITED_AND_INVALIDATED',
        targetId: event.id,
        before: { brief: event.brief, briefApproved: event.briefApproved, briefVersion: event.briefVersion },
        after: { brief: afterBrief, briefApproved: false, briefVersion: event.briefVersion + 1 },
        payload: {
          eventId: event.id,
          afterBrief,
          changedFields,
          affectedActorIds: [...affectedSet].sort(),
          invalidatesNotice
        },
        reason
      });
      return applyBatch(state, [evt], rules);
    }

    case 'CONFIRM_BRIEF': {
      if (!event) return fail(state, 'EVENT_NOT_FOUND', 'Event not found');
      const perm = evaluateActionRbac(actorRole, 'CONFIRM_BRIEF', rules);
      if (perm.decision !== 'ALLOW') return fail(state, perm.code, 'Only assigned teachers can confirm Brief');
      if (!event.teacherCodes.includes(actorId)) {
        return fail(state, 'TEACHER_NOT_ASSIGNED_TO_EVENT', 'Teacher is not assigned to this event');
      }
      if (event.status === 'ARCHIVED' || event.status === 'CANCELLED') {
        return fail(state, 'EVENT_IMMUTABLE', 'Cannot confirm Brief of archived/cancelled event');
      }

      const evt = makeAuditEvent(state, 1, {
        ts: nowTs,
        actorId,
        effectiveRole: actorRole,
        action: 'BRIEF_CONFIRMED',
        targetId: event.id,
        before: { briefApproved: event.briefApproved, briefVersion: event.briefVersion },
        after: { briefApproved: true, briefApprovedBy: actorId },
        payload: { eventId: event.id },
        reason
      });
      return applyBatch(state, [evt], rules);
    }

    case 'ASSIGN_ROTATION': {
      if (!event) return fail(state, 'EVENT_NOT_FOUND', 'Event not found');
      const perm = evaluateActionRbac(actorRole, 'ASSIGN_ROTATION', rules);
      if (perm.decision !== 'ALLOW') return fail(state, perm.code, 'Not authorised to assign rotation');
      if (event.status === 'ARCHIVED' || event.status === 'CANCELLED') {
        return fail(state, 'EVENT_IMMUTABLE', 'Event immutable');
      }

      const session = event.sessions[command.sessionId];
      if (!session) return fail(state, 'SESSION_NOT_FOUND', 'Session not found');

      // Basic Support Mode check (< 3 school days lead time)
      if (event.basicSupportOnly && !command.isCoreDispatch) {
        const maxAllowed =
          command.func === 'mc'
            ? rules.leadTimePolicy.basicSupportLimits.maxMcs
            : command.func === 'bs'
              ? rules.leadTimePolicy.basicSupportLimits.maxBackstage
              : rules.leadTimePolicy.basicSupportLimits.maxReception;
        if ((command.memberIds || []).length > maxAllowed && !reason) {
          return fail(
            state,
            'BASIC_SUPPORT_CAP_REQUIRES_REASON',
            `Basic Support mode (<3 school days) caps ${command.func} at ${maxAllowed}; override requires reason`
          );
        }
      }

      const suggestion = command.isCoreDispatch
        ? null
        : suggestFairRotation(
            state,
            {
              func: command.func,
              count: command.count || (command.memberIds || []).length,
              eventId: event.id,
              sessionId: session.id,
              startTs: session.startTs,
              endTs: session.endTs,
              track: event.track
            },
            rules
          );

      const chosenTeamId = command.teamId || suggestion?.recommendedTeamId;
      const chosenMemberIds =
        command.memberIds ||
        (suggestion ? suggestion.recommendedMembers.map((m) => m.memberId) : []);

      // Validate zero time-overlap double-booking for every chosen member!
      for (const mid of chosenMemberIds) {
        if (!state.members[mid] || state.members[mid].status === 'ARCHIVED_INACTIVE') {
          return fail(state, 'INVALID_OR_INACTIVE_MEMBER', `Member ${mid} is archived or does not exist`);
        }
        if (hasTimeOverlap(state, mid, session.startTs, session.endTs, event.id, session.id)) {
          return fail(state, 'MEMBER_TIME_OVERLAP', `Member ${mid} is already booked in an overlapping shift`);
        }
      }

      const isOverride = Boolean(
        suggestion &&
          (chosenTeamId !== suggestion.recommendedTeamId ||
            chosenMemberIds.slice().sort().join(',') !==
              suggestion.recommendedMembers.map((m) => m.memberId).sort().join(','))
      );

      if (isOverride && rules.fairRotationRules.requireOverrideReason && !String(reason || '').trim()) {
        return fail(state, 'ROTATION_OVERRIDE_REASON_REQUIRED', 'Overriding fair rotation requires an explicit reason');
      }

      const slots = [];
      // Ensure available Co-Leads of the team are also included as CO_LEAD slots if not Core-only dispatch
      const team = chosenTeamId ? state.teams[chosenTeamId] : null;
      if (team && !command.isCoreDispatch) {
        for (const lid of team.leadIds) {
          const m = state.members[lid];
          if (!m || m.status !== 'ACTIVE') continue;
          const sk = makeSlotKey(session.id, lid);
          if (!event.attendanceSlots[sk]) {
            slots.push({
              slotKey: sk,
              eventId: event.id,
              sessionId: session.id,
              memberId: lid,
              teamId: chosenTeamId,
              zoneId: command.zoneId || null,
              slotRole: 'CO_LEAD',
              dutyLabel: m.coLeadRank === 1 ? '統籌' : '支援',
              isPoolSlot: false,
              isCorePost: false,
              onDuty: true,
              status: 'UNMARKED',
              leaveCategory: null,
              leaveNoticeLeadHours: null,
              markedBy: null,
              markedAt: null,
              lastReason: ''
            });
          }
        }
      }

      for (const mid of chosenMemberIds) {
        const m = state.members[mid];
        const sk = makeSlotKey(session.id, mid);
        slots.push({
          slotKey: sk,
          eventId: event.id,
          sessionId: session.id,
          memberId: mid,
          teamId: chosenTeamId || m.teamId,
          zoneId: command.zoneId || null,
          slotRole: m.isChair ? 'EVENT_LEAD' : m.isCoLead ? 'CO_LEAD' : 'MEMBER',
          dutyLabel: (command.dutyLabels && command.dutyLabels[mid]) || (command.isCoreDispatch ? 'Core 崗位' : '當值'),
          isPoolSlot: false,
          isCorePost: Boolean(command.isCoreDispatch),
          onDuty: true,
          status: 'UNMARKED',
          leaveCategory: null,
          leaveNoticeLeadHours: null,
          markedBy: null,
          markedAt: null,
          lastReason: ''
        });
      }

      const evt = makeAuditEvent(state, 1, {
        ts: nowTs,
        actorId,
        effectiveRole: actorRole,
        action: isOverride ? 'ROTATION_OVERRIDDEN' : 'ROTATION_ASSIGNED',
        targetId: `${event.id}::${session.id}::${chosenTeamId || 'core'}`,
        before: { recommendedTeamId: suggestion?.recommendedTeamId || null },
        after: { teamId: chosenTeamId, memberIds: chosenMemberIds, isCoreDispatch: Boolean(command.isCoreDispatch) },
        payload: {
          eventId: event.id,
          teamId: chosenTeamId,
          sessionStartTs: session.startTs,
          isCoreDispatch: Boolean(command.isCoreDispatch),
          slots
        },
        reason
      });
      return applyBatch(state, [evt], rules);
    }

    case 'TOGGLE_ROSTER_MEMBER': {
      if (!event) return fail(state, 'EVENT_NOT_FOUND', 'Event not found');
      const slot = event.attendanceSlots[command.slotKey];
      if (!slot) return fail(state, 'SLOT_NOT_FOUND', 'Slot not found');

      const actorMember = state.members[actorId];
      const isOwnTeamCoLead = actorRole === 'CO_LEAD' && actorMember && actorMember.teamId === slot.teamId;
      if (actorRole !== 'EVENT_LEAD' && actorRole !== 'CA_TEACHER' && !isOwnTeamCoLead) {
        return fail(state, 'ROSTER_EDIT_FORBIDDEN', 'Cannot modify roster for another team');
      }
      if (event.status === 'ARCHIVED' || event.status === 'CANCELLED') {
        return fail(state, 'EVENT_IMMUTABLE', 'Event immutable');
      }

      // Loophole #25 Closure: Prevent hiding recorded attendance/absences by toggling off-duty after LIVE
      if (
        !command.onDuty &&
        (event.status === 'LIVE' || event.status === 'DEBRIEF_OPEN' || event.status === 'CLOSED') &&
        slot.status !== 'UNMARKED' &&
        actorRole !== 'CA_TEACHER'
      ) {
        return fail(
          state,
          'CANNOT_HIDE_RECORDED_ATTENDANCE',
          'Cannot toggle off-duty a member whose attendance/absence was already recorded after event start'
        );
      }

      const evt = makeAuditEvent(state, 1, {
        ts: nowTs,
        actorId,
        effectiveRole: actorRole,
        action: 'ROSTER_MEMBER_TOGGLED',
        targetId: `${event.id}::${slot.slotKey}`,
        before: { onDuty: slot.onDuty, dutyLabel: slot.dutyLabel },
        after: { onDuty: Boolean(command.onDuty), dutyLabel: command.dutyLabel ?? slot.dutyLabel },
        payload: {
          eventId: event.id,
          slotKey: slot.slotKey,
          onDuty: Boolean(command.onDuty),
          dutyLabel: command.dutyLabel
        },
        reason
      });
      return applyBatch(state, [evt], rules);
    }

    case 'MARK_ATTENDANCE': {
      if (!event) return fail(state, 'EVENT_NOT_FOUND', 'Event not found');
      const slotKey = command.slotKey || makeSlotKey(command.sessionId, command.targetMemberId);
      const slot = event.attendanceSlots[slotKey];
      if (!slot || !slot.onDuty) return fail(state, 'SLOT_NOT_FOUND', 'On-duty attendance slot not found');

      const session = event.sessions[slot.sessionId];
      if (!session) return fail(state, 'SESSION_NOT_FOUND', 'Session not found');

      const validStatuses = Object.keys(rules.statecharts.attendanceSlot.states).filter((s) => s !== 'UNMARKED');
      if (!validStatuses.includes(command.status)) {
        return fail(state, 'INVALID_ATTENDANCE_STATUS', `Invalid attendance status ${command.status}`);
      }

      const allowedTransitions = rules.statecharts.attendanceSlot.states[slot.status]?.transitions || [];
      if (slot.status !== command.status && !allowedTransitions.includes(command.status)) {
        return fail(state, 'INVALID_SLOT_TRANSITION', `Cannot transition slot from ${slot.status} to ${command.status}`);
      }

      const scopeKey =
        slot.slotRole === 'EVENT_LEAD'
          ? '__EVENT_LEAD__'
          : slot.slotRole === 'CO_LEAD'
            ? '__LEADS__'
            : slot.teamId;

      const escalation = computeEffectiveEscalationTier(state, event.id, slot.sessionId, scopeKey, nowTs, rules);
      const actorMember = state.members[actorId];
      const teamMatch =
        slot.memberId === actorId
          ? 'SELF'
          : actorMember && slot.teamId === actorMember.teamId
            ? 'SAME_TEAM'
            : 'OTHER_TEAM';

      const timeWindow = resolveTimeWindow(event, session, nowTs, rules);
      const actorPresence = resolveActorPresence(state, event, slot.sessionId, actorId);

      const rbac = evaluateAttendanceRbac(
        {
          actorRole,
          targetRole: slot.slotRole,
          actorPresence,
          teamMatch,
          timeWindow,
          escalationState: escalation ? escalation.tier : 'TIER_0_OWN_LEAD'
        },
        rules
      );

      if (rbac.decision !== 'ALLOW') {
        return fail(state, rbac.code, `RBAC denied (${rbac.ruleId}): ${rbac.code}`, rbac.ruleId);
      }

      const postDebriefOpenForCoLead =
        rbac.code === 'CO_LEAD_POST_EVENT_CORRECTION' &&
        event.status === 'DEBRIEF_OPEN' &&
        !(event.rollCallGates[makeGateKey(slot.sessionId, scopeKey)]?.postDebriefConfirmedAt);

      if (rbac.requiresReason && !postDebriefOpenForCoLead && !String(reason || '').trim()) {
        return fail(state, 'REASON_REQUIRED', `Action (${rbac.code}) requires an explicit audit reason`, rbac.ruleId);
      }

      const isPostArchive = timeWindow === 'ARCHIVED_LOCKED';
      const gateKey = makeGateKey(slot.sessionId, scopeKey);

      const eventsToEmit = [
        makeAuditEvent(state, 1, {
          ts: nowTs,
          actorId,
          effectiveRole: actorRole,
          action: isPostArchive ? 'TEACHER_POST_ARCHIVE_AMENDMENT' : 'ATTENDANCE_MARKED',
          targetId: `${event.id}::${slot.slotKey}`,
          before: { status: slot.status },
          after: { status: command.status },
          payload: {
            eventId: event.id,
            slotKey: slot.slotKey,
            newStatus: command.status,
            gateKey,
            scopeKey
          },
          reason,
          trigger: isPostArchive ? 'TEACHER_OVERRIDE' : 'USER_ACTION'
        })
      ];

      // Auto-reassign on-site contact if the marked-absent person was the event's on-site contact!
      if (isSlotUnavailableStatus(command.status) && event.notice?.onSiteContactId === slot.memberId) {
        const replacement = findAutoReplacementContact(state, event, slot.memberId);
        if (replacement) {
          eventsToEmit.push(
            makeAuditEvent(state, 2, {
              ts: nowTs,
              actorId: 'SYSTEM',
              effectiveRole: 'SYSTEM',
              action: 'CONTACT_AUTO_REASSIGNED',
              targetId: event.id,
              before: { onSiteContactId: slot.memberId },
              after: { onSiteContactId: replacement },
              payload: { eventId: event.id, newContactId: replacement },
              reason: `Previous contact ${slot.memberId} marked ${command.status}`,
              trigger: 'AUTO_ESCALATION'
            })
          );
        }
      }

      // Auto-flag cleanup queue if consecutiveNoShow reaches threshold
      if (command.status === 'ABSENT_UNEXCUSED') {
        const m = state.members[slot.memberId];
        if (
          m &&
          m.status === 'ACTIVE' &&
          m.stats.consecutiveNoShow + 1 >= rules.coreEligibilityRules.inactivityNoShowCleanupThreshold
        ) {
          eventsToEmit.push(
            makeAuditEvent(state, eventsToEmit.length + 1, {
              ts: nowTs,
              actorId: 'SYSTEM',
              effectiveRole: 'SYSTEM',
              action: 'MEMBER_CLEANUP_FLAGGED',
              targetId: m.id,
              before: { status: m.status, consecutiveNoShow: m.stats.consecutiveNoShow },
              after: { status: 'CLEANUP_FLAGGED', consecutiveNoShow: m.stats.consecutiveNoShow + 1 },
              payload: { memberId: m.id },
              reason: 'Consecutive unexcused absences reached cleanup threshold',
              trigger: 'AUTO_SYNC'
            })
          );
        }
      }

      return applyBatch(state, eventsToEmit, rules);
    }

    case 'REPORT_SELF_LEAVE': {
      if (!event) return fail(state, 'EVENT_NOT_FOUND', 'Event not found');
      const perm = evaluateActionRbac(actorRole, 'REPORT_SELF_LEAVE', rules);
      if (perm.decision !== 'ALLOW') return fail(state, perm.code, 'Not authorised to report self leave');
      if (event.status === 'ARCHIVED' || event.status === 'CANCELLED' || event.status === 'CLOSED') {
        return fail(state, 'EVENT_CLOSED_FOR_LEAVE', 'Cannot report leave on closed/archived event');
      }

      const slotKey = makeSlotKey(command.sessionId, actorId);
      const slot = event.attendanceSlots[slotKey];
      if (!slot || !slot.onDuty) return fail(state, 'NOT_ASSIGNED_TO_SESSION', 'You are not assigned to this session');
      if (isSlotAttendedStatus(slot.status)) {
        return fail(state, 'ALREADY_ATTENDED', 'Cannot report leave after already marked attended');
      }

      const session = event.sessions[command.sessionId];
      const leadTimeHours = (session.assemblyTs - nowTs) / HOUR_MS;
      const category = command.category || 'PERSONAL_OTHER'; // ACADEMIC_SCHOOL | SICK | PERSONAL_OTHER

      // Evaluate leaveClassificationTable (FIRST hit)
      let classified = null;
      for (const rule of rules.leaveClassificationTable.rules) {
        const w = rule.when;
        if (w.category && w.category !== category) continue;
        if (w.leadTimeHoursGte != null && !(leadTimeHours >= w.leadTimeHoursGte)) continue;
        if (w.leadTimeHoursLt != null && !(leadTimeHours < w.leadTimeHoursLt)) continue;
        classified = rule.then;
        break;
      }

      const eventsToEmit = [
        makeAuditEvent(state, 1, {
          ts: nowTs,
          actorId,
          effectiveRole: actorRole,
          action: 'LEAVE_REPORTED',
          targetId: `${event.id}::${slotKey}`,
          before: { status: slot.status },
          after: { status: classified.slotStatus, category, leadTimeHours: Math.round(leadTimeHours * 10) / 10 },
          payload: {
            eventId: event.id,
            slotKey,
            classifiedStatus: classified.slotStatus,
            category,
            leadTimeHours,
            incrementCareWatch: Boolean(classified.incrementCareWatch)
          },
          reason: reason || classified.reasonCode
        })
      ];

      // Auto-reassign on-site contact if this person was the on-site contact
      if (event.notice?.onSiteContactId === actorId) {
        const replacement = findAutoReplacementContact(state, event, actorId);
        if (replacement) {
          eventsToEmit.push(
            makeAuditEvent(state, 2, {
              ts: nowTs,
              actorId: 'SYSTEM',
              effectiveRole: 'SYSTEM',
              action: 'CONTACT_AUTO_REASSIGNED',
              targetId: event.id,
              before: { onSiteContactId: actorId },
              after: { onSiteContactId: replacement },
              payload: { eventId: event.id, newContactId: replacement },
              reason: `Contact ${actorId} reported leave`,
              trigger: 'AUTO_ESCALATION'
            })
          );
        }
      }

      return applyBatch(state, eventsToEmit, rules);
    }

    case 'SNOOZE_ROLL_CALL': {
      return fail(state, 'SNOOZE_DISABLED', 'Roll-call cannot be delayed');
    }

    case 'CONFIRM_ROLL_CALL': {
      if (!event) return fail(state, 'EVENT_NOT_FOUND', 'Event not found');
      const session = event.sessions[command.sessionId];
      if (!session) return fail(state, 'SESSION_NOT_FOUND', 'Session not found');
      if (event.status === 'ARCHIVED' || event.status === 'CANCELLED') {
        return fail(state, 'EVENT_IMMUTABLE', 'Cannot confirm roll-call on archived or cancelled event');
      }

      if (command.phase != null && command.phase !== 'ARRIVAL' && command.phase !== 'POST_DEBRIEF') {
        return fail(state, 'INVALID_ROLL_CALL_PHASE', `Invalid roll-call phase: ${command.phase}`);
      }
      const phase = command.phase === 'POST_DEBRIEF' ? 'POST_DEBRIEF' : 'ARRIVAL';
      const scopeKey = command.scopeKey;
      if (!scopeKey) return fail(state, 'MISSING_SCOPE_KEY', 'scopeKey is required');

      if (resolveActorPresence(state, event, session.id, actorId) !== 'ACTIVE_PRESENT') {
        return fail(state, 'ACTOR_ON_LEAVE_OR_ABSENT', 'Absent or on-leave actor cannot confirm roll-call');
      }

      const baseGateKey = makeGateKey(session.id, scopeKey);
      const gate = event.rollCallGates[baseGateKey] || {};

      if (phase === 'POST_DEBRIEF') {
        if (event.status !== 'DEBRIEF_OPEN') {
          return fail(state, 'DEBRIEF_NOT_OPEN', 'Post-debrief roll-call confirmation requires DEBRIEF_OPEN status');
        }
        if (!state.teams[scopeKey]) {
          return fail(state, 'INVALID_POST_DEBRIEF_SCOPE', 'Post-debrief roll-call applies to team scopes only');
        }
        if (gate.postDebriefConfirmedAt) {
          return fail(state, 'POST_DEBRIEF_ALREADY_CONFIRMED', 'Post-debrief roll-call already confirmed');
        }
        const postAcc = computePostDebriefAccountability(state, event, session.id, scopeKey);
        if (!postAcc || !postAcc.accountableActorIds.includes(actorId)) {
          return fail(state, 'NOT_ACCOUNTABLE_FOR_GATE', 'Only currently accountable actor may confirm post-debrief roll-call');
        }
      } else {
        const openBeforeMs = rules.proactiveGatePolicy.openBeforeAssemblyMinutes * MIN_MS;
        if (
          (event.status !== 'CONFIRMED' && event.status !== 'LIVE' && event.status !== 'DEBRIEF_OPEN') ||
          nowTs < session.assemblyTs - openBeforeMs
        ) {
          return fail(state, 'ROLL_CALL_WINDOW_NOT_OPEN', 'Arrival roll-call window is not open');
        }
        if (gate.confirmedAt) {
          return fail(state, 'ROLL_CALL_ALREADY_CONFIRMED', 'Arrival roll-call already confirmed');
        }
        const escalation = computeEffectiveEscalationTier(
          state,
          event.id,
          session.id,
          scopeKey,
          nowTs,
          rules
        );
        if (!escalation || !escalation.accountableActorIds.includes(actorId)) {
          return fail(state, 'NOT_ACCOUNTABLE_FOR_GATE', 'Only currently accountable actor may confirm roll-call');
        }
      }

      const actionableSlots = getScopeOnDutySlots(event, session.id, scopeKey, actorId);
      if (actionableSlots.length === 0) {
        return fail(state, 'NO_ACTIONABLE_SLOTS', 'No actionable on-duty members in this scope');
      }
      const unmarked = actionableSlots.filter((s) => s.status === 'UNMARKED');
      if (unmarked.length > 0) {
        return fail(
          state,
          'ROLL_CALL_INCOMPLETE',
          `${unmarked.length} member(s) still unmarked; all members must be marked before confirming`
        );
      }

      const isPostDebrief = phase === 'POST_DEBRIEF';
      const evt = makeAuditEvent(state, 1, {
        ts: nowTs,
        actorId,
        effectiveRole: actorRole,
        action: isPostDebrief ? 'POST_DEBRIEF_ROLL_CALL_CONFIRMED' : 'ROLL_CALL_CONFIRMED',
        targetId: isPostDebrief ? `${event.id}::${baseGateKey}::POST_DEBRIEF` : `${event.id}::${baseGateKey}`,
        before: isPostDebrief
          ? { postDebriefConfirmedAt: gate.postDebriefConfirmedAt || null }
          : { confirmedAt: gate.confirmedAt || null, state: gate.state || 'OPEN_BLOCKING' },
        after: isPostDebrief
          ? { postDebriefConfirmedAt: nowTs, postDebriefConfirmedBy: actorId }
          : { confirmedAt: nowTs, confirmedBy: actorId, state: 'COMPLETED' },
        payload: {
          eventId: event.id,
          gateKey: baseGateKey,
          sessionId: session.id,
          scopeKey,
          phase,
          memberCount: actionableSlots.length
        },
        reason
      });
      return applyBatch(state, [evt], rules);
    }

    case 'DELEGATE_ROLL_CALL': {
      if (!event) return fail(state, 'EVENT_NOT_FOUND', 'Event not found');
      const session = event.sessions[command.sessionId];
      if (!session) return fail(state, 'SESSION_NOT_FOUND', 'Session not found');

      if (command.phase != null && command.phase !== 'ARRIVAL' && command.phase !== 'POST_DEBRIEF') {
        return fail(state, 'INVALID_ROLL_CALL_PHASE', `Invalid roll-call phase: ${command.phase}`);
      }
      const phase =
        command.phase === 'POST_DEBRIEF' || String(command.gateKey || '').endsWith('::POST_DEBRIEF')
          ? 'POST_DEBRIEF'
          : 'ARRIVAL';

      if (phase === 'POST_DEBRIEF') {
        if (event.status !== 'DEBRIEF_OPEN') {
          return fail(state, 'DEBRIEF_NOT_OPEN', 'Post-debrief delegation requires DEBRIEF_OPEN status');
        }
        const postAcc = computePostDebriefAccountability(state, event, command.sessionId, command.scopeKey);
        if (!postAcc || !postAcc.accountableActorIds.includes(actorId)) {
          return fail(state, 'NOT_ACCOUNTABLE_FOR_GATE', 'Only currently accountable actor may delegate post-debrief roll-call');
        }
      } else {
        const escalation = computeEffectiveEscalationTier(
          state,
          event.id,
          command.sessionId,
          command.scopeKey,
          nowTs,
          rules
        );
        if (!escalation || !escalation.accountableActorIds.includes(actorId)) {
          return fail(state, 'NOT_ACCOUNTABLE_FOR_GATE', 'Only currently accountable actor may delegate roll-call');
        }
      }

      const delegateId = command.delegateToId;
      if (!delegateId || delegateId === actorId) {
        return fail(state, 'INVALID_DELEGATE', 'Cannot delegate to self or empty actor');
      }
      if (resolveActorPresence(state, event, command.sessionId, delegateId) !== 'ACTIVE_PRESENT') {
        return fail(state, 'DELEGATE_UNAVAILABLE', 'Delegate is on leave or absent');
      }

      // Single source of truth: exact same eligibility predicate as getEligibleRollCallDelegates!
      const eligible = getEligibleRollCallDelegates(
        state,
        event.id,
        command.sessionId,
        command.scopeKey,
        actorId,
        rules
      );
      if (!eligible.some((c) => c.id === delegateId)) {
        return fail(state, 'DELEGATE_NOT_AUTHORISED', 'Delegate must be an eligible partner Co-Lead, Event Lead, Chair, or supervising CA Teacher');
      }

      const gateKey = makeGateKey(command.sessionId, command.scopeKey);
      const evt = makeAuditEvent(state, 1, {
        ts: nowTs,
        actorId,
        effectiveRole: actorRole,
        action: 'ROLL_CALL_DELEGATED',
        targetId: phase === 'POST_DEBRIEF' ? `${event.id}::${gateKey}::POST_DEBRIEF` : `${event.id}::${gateKey}`,
        before: { accountable: actorId, phase },
        after: { delegatedToId: delegateId, phase },
        payload: {
          eventId: event.id,
          gateKey,
          sessionId: command.sessionId,
          scopeKey: command.scopeKey,
          delegateToId: delegateId,
          phase
        },
        reason
      });
      return applyBatch(state, [evt], rules);
    }

    case 'INITIATE_HANDOVER': {
      if (!event) return fail(state, 'EVENT_NOT_FOUND', 'Event not found');
      if (event.activeEventLeadId !== actorId) {
        return fail(state, 'ONLY_ACTIVE_EVENT_LEAD_CAN_HANDOVER', 'Only the current active Event Lead may initiate handover');
      }
      if (event.status === 'ARCHIVED' || event.status === 'CANCELLED') {
        return fail(state, 'EVENT_IMMUTABLE', 'Cannot hand over archived/cancelled event');
      }
      if (event.handover.state === 'PENDING_ACCEPTANCE') {
        return fail(state, 'HANDOVER_ALREADY_PENDING', 'A handover is already pending acceptance');
      }
      const delegateId = command.delegateId;
      if (!delegateId || delegateId === actorId) {
        return fail(state, 'CANNOT_HANDOVER_TO_SELF', 'Cannot hand over to self');
      }
      const delegateMember = state.members[delegateId];
      if (!delegateMember || delegateMember.status !== 'ACTIVE') {
        return fail(state, 'INVALID_DELEGATE', 'Delegate must be an active CA member');
      }
      const coreInfo = computeCoreStatus(state, delegateId, rules);
      if (!delegateMember.isChair && !delegateMember.isCoLead && !(coreInfo && coreInfo.isCore)) {
        return fail(state, 'DELEGATE_MUST_BE_LEADER_OR_CORE', 'Deputy Event Lead must be Chair, Co-Lead, or Core');
      }
      if (resolveActorPresence(state, event, command.sessionId || null, delegateId) !== 'ACTIVE_PRESENT') {
        return fail(state, 'DELEGATE_ON_LEAVE_OR_ABSENT', 'Cannot hand over to someone who is on leave or absent');
      }

      const deputyQuickCard = buildDeputyQuickCard(state, event.id, nowTs, rules);
      const evt = makeAuditEvent(state, 1, {
        ts: nowTs,
        actorId,
        effectiveRole: actorRole,
        action: 'HANDOVER_INITIATED',
        targetId: event.id,
        before: { activeEventLeadId: event.activeEventLeadId, handoverState: event.handover.state },
        after: { pendingDelegateId: delegateId, handoverState: 'PENDING_ACCEPTANCE' },
        payload: { eventId: event.id, delegateId, deputyQuickCard },
        reason: reason || 'MID_EVENT_HANDOVER'
      });
      return applyBatch(state, [evt], rules);
    }

    case 'ACCEPT_HANDOVER': {
      if (!event) return fail(state, 'EVENT_NOT_FOUND', 'Event not found');
      if (event.handover.state !== 'PENDING_ACCEPTANCE' || event.handover.pendingDelegateId !== actorId) {
        return fail(state, 'NO_PENDING_HANDOVER_FOR_ACTOR', 'No pending handover addressed to this actor');
      }
      if (resolveActorPresence(state, event, command.sessionId || null, actorId) !== 'ACTIVE_PRESENT') {
        return fail(state, 'ACTOR_ON_LEAVE_OR_ABSENT', 'Unavailable actor cannot accept handover');
      }

      const evt = makeAuditEvent(state, 1, {
        ts: nowTs,
        actorId,
        effectiveRole: actorRole,
        action: 'HANDOVER_ACCEPTED',
        targetId: event.id,
        before: { activeEventLeadId: event.activeEventLeadId, handoverState: 'PENDING_ACCEPTANCE' },
        after: { activeEventLeadId: actorId, handoverState: 'ACTIVE_DELEGATED' },
        payload: { eventId: event.id, delegateId: actorId },
        reason
      });
      return applyBatch(state, [evt], rules);
    }

    case 'REJECT_HANDOVER': {
      if (!event) return fail(state, 'EVENT_NOT_FOUND', 'Event not found');
      if (event.handover.state !== 'PENDING_ACCEPTANCE' || event.handover.pendingDelegateId !== actorId) {
        return fail(state, 'NO_PENDING_HANDOVER_FOR_ACTOR', 'No pending handover to reject');
      }
      const evt = makeAuditEvent(state, 1, {
        ts: nowTs,
        actorId,
        effectiveRole: actorRole,
        action: 'HANDOVER_REJECTED',
        targetId: event.id,
        before: { pendingDelegateId: actorId, handoverState: 'PENDING_ACCEPTANCE' },
        after: { activeEventLeadId: event.activeEventLeadId, handoverState: 'NONE' },
        payload: { eventId: event.id },
        reason
      });
      return applyBatch(state, [evt], rules);
    }

    case 'RETURN_HANDOVER': {
      if (!event) return fail(state, 'EVENT_NOT_FOUND', 'Event not found');
      if (event.handover.state !== 'ACTIVE_DELEGATED') {
        return fail(state, 'NO_ACTIVE_HANDOVER', 'No active delegated handover to return');
      }
      if (actorId !== event.activeEventLeadId && actorId !== event.originalEventLeadId && actorRole !== 'CA_TEACHER') {
        return fail(state, 'FORBIDDEN_HANDOVER_RETURN', 'Only active deputy, original lead, or CA Teacher may return handover');
      }
      const evt = makeAuditEvent(state, 1, {
        ts: nowTs,
        actorId,
        effectiveRole: actorRole,
        action: 'HANDOVER_RETURNED',
        targetId: event.id,
        before: { activeEventLeadId: event.activeEventLeadId, handoverState: 'ACTIVE_DELEGATED' },
        after: { activeEventLeadId: event.originalEventLeadId, handoverState: 'RETURNED' },
        payload: { eventId: event.id },
        reason
      });
      return applyBatch(state, [evt], rules);
    }

    case 'FORCE_TEACHER_TAKEOVER': {
      if (!event) return fail(state, 'EVENT_NOT_FOUND', 'Event not found');
      const perm = evaluateActionRbac(actorRole, 'FORCE_TEACHER_TAKEOVER', rules);
      if (perm.decision !== 'ALLOW') return fail(state, perm.code, 'Only CA Teacher may force takeover');
      const newLeadId = command.newLeadId;
      if (!newLeadId || (!state.members[newLeadId] && !state.teachers[newLeadId])) {
        return fail(state, 'INVALID_NEW_LEAD', 'Invalid replacement lead');
      }
      if (!String(reason || '').trim()) {
        return fail(state, 'REASON_REQUIRED', 'Teacher takeover requires an explicit reason');
      }

      const evt = makeAuditEvent(state, 1, {
        ts: nowTs,
        actorId,
        effectiveRole: actorRole,
        action: 'TEACHER_TAKEOVER',
        targetId: event.id,
        before: { activeEventLeadId: event.activeEventLeadId },
        after: { activeEventLeadId: newLeadId },
        payload: { eventId: event.id, newLeadId },
        reason,
        trigger: 'TEACHER_OVERRIDE'
      });
      return applyBatch(state, [evt], rules);
    }

    case 'CLAIM_POOL_SHIFT': {
      if (!event) return fail(state, 'EVENT_NOT_FOUND', 'Event not found');
      const perm = evaluateActionRbac(actorRole, 'CLAIM_POOL_SHIFT', rules);
      if (perm.decision !== 'ALLOW') return fail(state, perm.code, 'Not authorised to claim Pool shift');
      if (event.status === 'ARCHIVED' || event.status === 'CANCELLED' || event.status === 'CLOSED') {
        return fail(state, 'EVENT_CLOSED', 'Cannot claim shift on closed event');
      }

      const session = event.sessions[command.sessionId];
      const zone = session?.zones?.[command.zoneId];
      if (!session || !zone || !zone.isPool) {
        return fail(state, 'POOL_ZONE_NOT_FOUND', 'Pool shift zone not found');
      }
      if (zone.claimedMemberIds.includes(actorId)) {
        return fail(state, 'ALREADY_CLAIMED', 'Member already claimed this shift');
      }
      // Prevent claiming a second zone in the same session if already listed in any zone
      for (const otherZone of Object.values(session.zones || {})) {
        if (otherZone.claimedMemberIds.includes(actorId)) {
          return fail(state, 'ALREADY_CLAIMED_IN_SESSION', 'Member already holds a shift in this session');
        }
      }
      if (zone.claimedMemberIds.length >= zone.target) {
        return fail(state, 'POOL_SHIFT_FULL', 'Pool shift capacity reached');
      }
      if (hasTimeOverlap(state, actorId, session.startTs, session.endTs, null, null)) {
        return fail(state, 'MEMBER_TIME_OVERLAP', 'Cannot claim overlapping shift or duty');
      }

      const m = state.members[actorId];
      const slotKey = makeSlotKey(session.id, actorId);
      const slot = {
        slotKey,
        eventId: event.id,
        sessionId: session.id,
        memberId: actorId,
        teamId: m.teamId,
        zoneId: zone.id,
        slotRole: 'MEMBER',
        dutyLabel: zone.title,
        isPoolSlot: true,
        isCorePost: false,
        onDuty: true,
        status: 'UNMARKED',
        leaveCategory: null,
        leaveNoticeLeadHours: null,
        markedBy: null,
        markedAt: null,
        lastReason: ''
      };

      const evt = makeAuditEvent(state, 1, {
        ts: nowTs,
        actorId,
        effectiveRole: actorRole,
        action: 'POOL_SHIFT_CLAIMED',
        targetId: `${event.id}::${session.id}::${zone.id}`,
        before: { filled: zone.claimedMemberIds.length, target: zone.target },
        after: { filled: zone.claimedMemberIds.length + 1, target: zone.target, memberId: actorId },
        payload: { eventId: event.id, sessionId: session.id, zoneId: zone.id, memberId: actorId, slot },
        reason
      });
      return applyBatch(state, [evt], rules);
    }

    case 'DROP_POOL_SHIFT': {
      if (!event) return fail(state, 'EVENT_NOT_FOUND', 'Event not found');
      const session = event.sessions[command.sessionId];
      const zone = session?.zones?.[command.zoneId];
      if (!session || !zone || !zone.claimedMemberIds.includes(actorId)) {
        return fail(state, 'NOT_CLAIMED_BY_ACTOR', 'Member has not claimed this shift');
      }
      const slotKey = makeSlotKey(session.id, actorId);
      const slot = event.attendanceSlots[slotKey];
      if (slot && isSlotAttendedStatus(slot.status)) {
        return fail(state, 'ALREADY_ATTENDED', 'Cannot drop shift after marked attended');
      }

      const leadTimeHours = (session.assemblyTs - nowTs) / HOUR_MS;
      const category = command.category || 'PERSONAL_OTHER';
      const lateDrop =
        leadTimeHours < rules.leadTimePolicy.leaveAdvanceNoticeHours &&
        category !== 'ACADEMIC_SCHOOL' &&
        category !== 'SICK';
      const classifiedStatus = lateDrop ? 'LEAVE_LATE_NOTICE' : 'LEAVE_EXCUSED';

      const evt = makeAuditEvent(state, 1, {
        ts: nowTs,
        actorId,
        effectiveRole: actorRole,
        action: 'POOL_SHIFT_DROPPED',
        targetId: `${event.id}::${session.id}::${zone.id}`,
        before: { filled: zone.claimedMemberIds.length },
        after: { filled: zone.claimedMemberIds.length - 1, lateDrop, classifiedStatus },
        payload: {
          eventId: event.id,
          sessionId: session.id,
          zoneId: zone.id,
          memberId: actorId,
          slotKey,
          lateDrop,
          classifiedStatus
        },
        reason: reason || category
      });
      return applyBatch(state, [evt], rules);
    }

    case 'PUBLISH_NOTICE': {
      if (!event) return fail(state, 'EVENT_NOT_FOUND', 'Event not found');
      const perm = evaluateActionRbac(actorRole, 'PUBLISH_NOTICE', rules);
      if (perm.decision !== 'ALLOW') return fail(state, perm.code, 'Not authorised to publish notice');

      const merged = {
        assemblyTime: command.noticeFields?.assemblyTime ?? event.notice.assemblyTime,
        venue: command.noticeFields?.venue ?? event.notice.venue,
        onSiteContactId: command.noticeFields?.onSiteContactId ?? event.notice.onSiteContactId
      };

      for (const reqField of rules.leadTimePolicy.requiredNoticeTriad) {
        if (!String(merged[reqField] || '').trim()) {
          return fail(state, 'NOTICE_TRIAD_INCOMPLETE', `Missing required notice field: ${reqField}`);
        }
      }
      // Verify onSiteContactId is actually active (not on leave/absent!)
      if (resolveActorPresence(state, event, null, merged.onSiteContactId) !== 'ACTIVE_PRESENT') {
        return fail(state, 'NOTICE_CONTACT_UNAVAILABLE', `On-site contact ${merged.onSiteContactId} is currently on leave/absent`);
      }

      const hash = computeNoticeHash(merged, event.scheduledTeamIds);
      const evt = makeAuditEvent(state, 1, {
        ts: nowTs,
        actorId,
        effectiveRole: actorRole,
        action: 'NOTICE_PUBLISHED',
        targetId: event.id,
        before: { notice: event.notice },
        after: { notice: merged, stale: false },
        payload: { eventId: event.id, noticeFields: merged, hash },
        reason
      });
      return applyBatch(state, [evt], rules);
    }

    case 'UPSERT_AWARDEE': {
      if (!event) return fail(state, 'EVENT_NOT_FOUND', 'Event not found');
      const perm = evaluateActionRbac(actorRole, 'EDIT_AWARDEES', rules);
      if (perm.decision !== 'ALLOW') return fail(state, perm.code, 'Not authorised to edit awardees');
      if (event.status === 'ARCHIVED' || event.status === 'CANCELLED') {
        return fail(state, 'EVENT_IMMUTABLE', 'Event immutable');
      }

      const nextRounds = clone(event.awardRounds || []);
      let round = nextRounds.find((r) => r.id === command.roundId);
      if (!round) {
        round = {
          id: command.roundId,
          title: command.roundTitle || command.roundId,
          leadIn: command.roundLeadIn || '',
          note: '',
          awardees: []
        };
        nextRounds.push(round);
      }
      const normalizedAw = normalizeAwardee(command.awardee, rules);
      const idx = round.awardees.findIndex((a) => a.id === normalizedAw.id);
      if (idx >= 0) round.awardees[idx] = normalizedAw;
      else round.awardees.push(normalizedAw);

      const evt = makeAuditEvent(state, 1, {
        ts: nowTs,
        actorId,
        effectiveRole: actorRole,
        action: 'AWARDEE_UPDATED',
        targetId: `${event.id}::${command.roundId}::${normalizedAw.id}`,
        before: { scriptRevision: event.script.revision },
        after: { scriptRevision: event.script.revision + 1, awardee: normalizedAw },
        payload: { eventId: event.id, awardRounds: nextRounds },
        reason
      });
      return applyBatch(state, [evt], rules);
    }

    case 'SUBMIT_SIGN_OUT': {
      if (!event) return fail(state, 'EVENT_NOT_FOUND', 'Event not found');
      const perm = evaluateActionRbac(actorRole, 'SUBMIT_SIGN_OUT', rules);
      if (perm.decision !== 'ALLOW') return fail(state, perm.code, 'Not authorised to submit sign-out');

      const access = getDebriefAccess(state, event.id, actorId, nowTs, rules);
      if (!access.visible) {
        return fail(state, access.reason, `Debrief not accessible: ${access.reason}`);
      }
      if (!access.canSubmitSignOut) {
        return fail(state, 'MUST_HAVE_ATTENDED_TO_SIGN_OUT', 'Only attended active members may submit Sign-Out');
      }

      // Loophole #23 Closure: No self-praise!
      if (command.nomineeId && command.nomineeId === actorId) {
        return fail(state, 'SELF_PRAISE_FORBIDDEN', 'Cannot nominate yourself for teammate recognition');
      }

      const signOut = {
        skills: [...(command.skills || [])],
        smooth: command.smooth !== false,
        blocker: command.smooth === false ? String(command.blocker || '') : '',
        nomineeId: command.nomineeId || null,
        praiseTag: command.praiseTag || '',
        submittedAt: nowTs
      };

      const evt = makeAuditEvent(state, 1, {
        ts: nowTs,
        actorId,
        effectiveRole: actorRole,
        action: 'DEBRIEF_SIGN_OUT_SUBMITTED',
        targetId: `${event.id}::${actorId}`,
        before: event.debrief.signOuts[actorId] || null,
        after: signOut,
        payload: { eventId: event.id, signOut },
        reason
      });
      return applyBatch(state, [evt], rules);
    }

    case 'SUBMIT_CLOSE_OUT': {
      if (!event) return fail(state, 'EVENT_NOT_FOUND', 'Event not found');
      const perm = evaluateActionRbac(actorRole, 'SUBMIT_CLOSE_OUT', rules);
      if (perm.decision !== 'ALLOW') return fail(state, perm.code, 'Not authorised to submit close-out');
      const access = getDebriefAccess(state, event.id, actorId, nowTs, rules);
      if (!access.visible || !access.canSubmitCloseOut) {
        return fail(state, access.reason || 'DEBRIEF_NOT_OPEN', 'Close-out requires event started/ended and not archived');
      }

      const closeOut = {
        actorId,
        role: actorRole,
        keep: String(command.keep || '').trim(),
        fix: String(command.fix || '').trim(),
        submittedAt: nowTs
      };

      const eventsToEmit = [
        makeAuditEvent(state, 1, {
          ts: nowTs,
          actorId,
          effectiveRole: actorRole,
          action: 'DEBRIEF_CLOSE_OUT_SUBMITTED',
          targetId: `${event.id}::${actorId}`,
          before: null,
          after: closeOut,
          payload: { eventId: event.id, closeOut },
          reason
        })
      ];

      // Auto-create carryover issue if non-empty `fix`
      if (closeOut.fix) {
        const issue = {
          id: `iss-${state.meta.seq + 2}`,
          sourceEventId: event.id,
          sourceEventName: event.name,
          category: event.category,
          track: event.track,
          venue: event.venue,
          keep: closeOut.keep,
          fix: closeOut.fix,
          authorId: actorId,
          createdAt: nowTs,
          status: 'OPEN',
          resolvedByEventId: null,
          resolvedAt: null
        };
        eventsToEmit.push(
          makeAuditEvent(state, 2, {
            ts: nowTs,
            actorId: 'SYSTEM',
            effectiveRole: 'SYSTEM',
            action: 'CARRYOVER_CREATED',
            targetId: issue.id,
            before: null,
            after: issue,
            payload: { issue },
            reason: 'Auto-extracted from leader close-out fix line',
            trigger: 'AUTO_SYNC'
          })
        );
      }

      return applyBatch(state, eventsToEmit, rules);
    }

    case 'RESOLVE_CARRYOVER': {
      const perm = evaluateActionRbac(actorRole, 'RESOLVE_CARRYOVER', rules);
      if (perm.decision !== 'ALLOW') return fail(state, perm.code, 'Not authorised to resolve carryover');
      const issue = state.carryoverIssues.find((i) => i.id === command.issueId);
      if (!issue || issue.status === 'RESOLVED') {
        return fail(state, 'ISSUE_NOT_OPEN', 'Carryover issue not found or already resolved');
      }
      const evt = makeAuditEvent(state, 1, {
        ts: nowTs,
        actorId,
        effectiveRole: actorRole,
        action: 'CARRYOVER_RESOLVED',
        targetId: issue.id,
        before: { status: 'OPEN' },
        after: { status: 'RESOLVED', resolvedByEventId: command.resolvedByEventId || null },
        payload: { issueId: issue.id, resolvedByEventId: command.resolvedByEventId || null },
        reason
      });
      return applyBatch(state, [evt], rules);
    }

    case 'OVERRIDE_CORE': {
      const perm = evaluateActionRbac(actorRole, 'OVERRIDE_CORE', rules);
      if (perm.decision !== 'ALLOW') return fail(state, perm.code, 'Not authorised to override Core');
      const target = state.members[command.targetMemberId];
      if (!target) return fail(state, 'MEMBER_NOT_FOUND', 'Target member not found');
      if (!String(reason || '').trim()) {
        return fail(state, 'REASON_REQUIRED', 'Core override requires an explicit reason');
      }
      const overrideObj = command.mode
        ? { mode: command.mode, reason, actorId, ts: nowTs }
        : null;
      const evt = makeAuditEvent(state, 1, {
        ts: nowTs,
        actorId,
        effectiveRole: actorRole,
        action: 'CORE_OVERRIDDEN',
        targetId: target.id,
        before: { coreOverride: target.coreOverride },
        after: { coreOverride: overrideObj },
        payload: { memberId: target.id, override: overrideObj },
        reason
      });
      return applyBatch(state, [evt], rules);
    }

    case 'ARCHIVE_INACTIVE_MEMBER': {
      const perm = evaluateActionRbac(actorRole, 'ARCHIVE_INACTIVE_MEMBER', rules);
      if (perm.decision !== 'ALLOW') return fail(state, perm.code, 'Only CA Teacher may archive inactive member');
      const target = state.members[command.targetMemberId];
      if (!target) return fail(state, 'MEMBER_NOT_FOUND', 'Member not found');
      if (!String(reason || '').trim()) {
        return fail(state, 'REASON_REQUIRED', 'Archiving member requires an explicit reason');
      }
      const evt = makeAuditEvent(state, 1, {
        ts: nowTs,
        actorId,
        effectiveRole: actorRole,
        action: 'MEMBER_ARCHIVED',
        targetId: target.id,
        before: { status: target.status },
        after: { status: 'ARCHIVED_INACTIVE' },
        payload: { memberId: target.id },
        reason,
        trigger: 'TEACHER_OVERRIDE'
      });
      return applyBatch(state, [evt], rules);
    }

    case 'COPY_ACCOUNT_CREDENTIAL': {
      const targetCode = command.targetAccountCode;
      const targetMeta = state.credentials?.[targetCode];
      if (!targetMeta) return fail(state, 'ACCOUNT_NOT_FOUND', `Account ${targetCode} not found`);

      const rbac = evaluateCredentialRbac(
        {
          actorRole,
          targetAccountRole: targetMeta.targetRole,
          isSelf: actorId === targetCode,
          isSameTeam: isSameOperationalTeam(state, actorId, targetCode),
          credentialAction: 'COPY_ACCOUNT_CREDENTIAL'
        },
        rules
      );
      if (rbac.decision !== 'ALLOW') {
        return fail(state, rbac.code, `Credential copy denied (${rbac.ruleId}): ${rbac.code}`, rbac.ruleId);
      }
      if (rbac.requiresReason && !String(reason || '').trim()) {
        return fail(state, 'REASON_REQUIRED', 'Copying another CA Teacher credential requires an audit reason', rbac.ruleId);
      }

      // SECURITY INVARIANT: ZERO plaintext password anywhere in auditLog!
      const evt = makeAuditEvent(state, 1, {
        ts: nowTs,
        actorId,
        effectiveRole: actorRole,
        action: 'CREDENTIAL_COPIED',
        targetId: targetCode,
        before: null,
        after: { targetAccountCode: targetCode, copied: true },
        payload: { targetAccountCode: targetCode },
        reason
      });
      const out = applyBatch(state, [evt], rules);
      return {
        ...out,
        credential: {
          accountCode: targetCode,
          demoPassword: deriveDemoPassword(targetCode, targetMeta.rotationCount),
          mustChangeOnNextLogin: targetMeta.mustChangeOnNextLogin
        }
      };
    }

    case 'RESET_ACCOUNT_PASSWORD': {
      const targetCode = command.targetAccountCode;
      const targetMeta = state.credentials?.[targetCode];
      if (!targetMeta) return fail(state, 'ACCOUNT_NOT_FOUND', `Account ${targetCode} not found`);

      const rbac = evaluateCredentialRbac(
        {
          actorRole,
          targetAccountRole: targetMeta.targetRole,
          isSelf: actorId === targetCode,
          isSameTeam: isSameOperationalTeam(state, actorId, targetCode),
          credentialAction: 'RESET_ACCOUNT_PASSWORD'
        },
        rules
      );
      if (rbac.decision !== 'ALLOW') {
        return fail(state, rbac.code, `Password reset denied (${rbac.ruleId}): ${rbac.code}`, rbac.ruleId);
      }
      if (rbac.requiresReason && !String(reason || '').trim()) {
        return fail(state, 'REASON_REQUIRED', 'Resetting account password requires an audit reason', rbac.ruleId);
      }

      const nextRotation = (targetMeta.rotationCount || 0) + 1;
      const newSecret = deriveDemoPassword(targetCode, nextRotation);
      const fp = computePasswordFingerprint(newSecret);

      // SECURITY INVARIANT: ZERO plaintext password anywhere in auditLog!
      const evt = makeAuditEvent(state, 1, {
        ts: nowTs,
        actorId,
        effectiveRole: actorRole,
        action: 'CREDENTIAL_PASSWORD_RESET',
        targetId: targetCode,
        before: { rotationCount: targetMeta.rotationCount, mustChangeOnNextLogin: targetMeta.mustChangeOnNextLogin },
        after: { targetAccountCode: targetCode, rotated: true, rotationCount: nextRotation, mustChangeOnNextLogin: true },
        payload: {
          targetAccountCode: targetCode,
          rotated: true,
          rotationCount: nextRotation,
          mustChangeOnNextLogin: true,
          passwordFingerprint: fp
        },
        reason
      });
      const out = applyBatch(state, [evt], rules);
      return {
        ...out,
        credential: {
          accountCode: targetCode,
          demoPassword: newSecret,
          mustChangeOnNextLogin: true
        }
      };
    }

    case 'CHANGE_OWN_PASSWORD': {
      const targetCode = command.targetAccountCode || actorId;
      const targetMeta = state.credentials?.[targetCode];
      if (!targetMeta) return fail(state, 'ACCOUNT_NOT_FOUND', `Account ${targetCode} not found`);

      const rbac = evaluateCredentialRbac(
        {
          actorRole,
          targetAccountRole: targetMeta.targetRole,
          isSelf: actorId === targetCode,
          isSameTeam: isSameOperationalTeam(state, actorId, targetCode),
          credentialAction: 'CHANGE_OWN_PASSWORD'
        },
        rules
      );
      if (rbac.decision !== 'ALLOW') {
        return fail(state, rbac.code, `Own password change denied (${rbac.ruleId}): ${rbac.code}`, rbac.ruleId);
      }

      const newPassword = String(command.newPassword || '').trim();
      const minLen = rules.credentialPolicy?.minPasswordLength || 6;
      if (newPassword.length < minLen) {
        return fail(state, 'PASSWORD_TOO_SHORT', `Password must be at least ${minLen} characters`);
      }

      const nextRotation = (targetMeta.rotationCount || 0) + 1;
      const fp = computePasswordFingerprint(newPassword);

      // SECURITY INVARIANT: NEVER include newPassword or any substring of it in auditLog!
      const evt = makeAuditEvent(state, 1, {
        ts: nowTs,
        actorId,
        effectiveRole: actorRole,
        action: 'CREDENTIAL_OWN_PASSWORD_CHANGED',
        targetId: targetCode,
        before: { rotationCount: targetMeta.rotationCount, mustChangeOnNextLogin: targetMeta.mustChangeOnNextLogin },
        after: { targetAccountCode: targetCode, rotated: true, rotationCount: nextRotation, mustChangeOnNextLogin: false },
        payload: {
          targetAccountCode: targetCode,
          rotated: true,
          rotationCount: nextRotation,
          mustChangeOnNextLogin: false,
          passwordFingerprint: fp
        },
        reason: 'SELF_PASSWORD_ROTATION'
      });
      return applyBatch(state, [evt], rules);
    }

    default:
      return fail(state, 'UNKNOWN_COMMAND', `Unhandled command type: ${type}`);
  }
}

/**
 * Pure Clock Advancement Engine:
 * - Rejects backwards clock skew
 * - Transitions CONFIRMED -> LIVE at firstSessionStart - 15m
 * - Fires idempotent ROLL_CALL_SLA_BREACHED events at T+10m (Tier 2) and T+20m / sessionEnd (Tier 3)
 * - Transitions LIVE -> DEBRIEF_OPEN after last session ends
 */
export function tickClock(state, nowTs, rules) {
  if (typeof nowTs !== 'number' || nowTs < state.meta.lastClockTs) {
    return fail(state, 'CLOCK_REGRESSION_REJECTED', 'Clock timestamp cannot move backwards');
  }

  const openBeforeMs = rules.proactiveGatePolicy.openBeforeAssemblyMinutes * MIN_MS;
  const slaT2Ms = rules.proactiveGatePolicy.slaEscalateToEventLeadMinutes * MIN_MS;
  const slaT3Ms = rules.proactiveGatePolicy.slaEscalateToCaTeacherMinutes * MIN_MS;

  let current = state;
  const emitted = [];

  for (const evId of Object.keys(current.events)) {
    const ev = current.events[evId];
    const sessions = Object.values(ev.sessions || {});
    if (sessions.length === 0) continue;

    const earliestAssembly = Math.min(...sessions.map((s) => s.assemblyTs));
    const latestEnd = Math.max(...sessions.map((s) => s.endTs));

    // Auto-start CONFIRMED -> LIVE
    if (ev.status === 'CONFIRMED' && nowTs >= earliestAssembly - openBeforeMs) {
      const res = dispatch(
        current,
        { type: 'TRANSITION_EVENT', actorId: 'SYSTEM', eventId: ev.id, toStatus: 'LIVE', nowTs, reason: 'CLOCK_OPEN_WINDOW' },
        rules
      );
      if (res.ok) {
        current = res.state;
        emitted.push(...res.events);
      }
    }

    const updatedEv = current.events[evId];
    if (updatedEv.status === 'LIVE' || updatedEv.status === 'DEBRIEF_OPEN') {
      // Check every session & scope for SLA breaches
      for (const session of Object.values(updatedEv.sessions)) {
        const scopes = new Set();
        for (const slot of Object.values(updatedEv.attendanceSlots)) {
          if (slot.sessionId === session.id && slot.onDuty && slot.status === 'UNMARKED') {
            const sk =
              slot.slotRole === 'EVENT_LEAD'
                ? '__EVENT_LEAD__'
                : slot.slotRole === 'CO_LEAD'
                  ? '__LEADS__'
                  : slot.teamId;
            scopes.add(sk);
          }
        }

        for (const scopeKey of scopes) {
          const gateKey = makeGateKey(session.id, scopeKey);
          const gate = updatedEv.rollCallGates[gateKey] || {};

          // Tier 2 breach at T+10m (for team member scopes)
          if (
            scopeKey !== '__LEADS__' &&
            scopeKey !== '__EVENT_LEAD__' &&
            nowTs > session.assemblyTs + slaT2Ms &&
            !gate.slaT2BreachedAt
          ) {
            const evt = makeAuditEvent(current, 1, {
              ts: nowTs,
              actorId: 'SYSTEM',
              effectiveRole: 'SYSTEM',
              action: 'ROLL_CALL_SLA_BREACHED',
              targetId: `${updatedEv.id}::${gateKey}`,
              before: { gateState: gate.state || 'OPEN_BLOCKING' },
              after: { gateState: 'ESCALATED_T2', tier: 'TIER_2_EVENT_LEAD' },
              payload: {
                eventId: updatedEv.id,
                gateKey,
                sessionId: session.id,
                scopeKey,
                tier: 'TIER_2_EVENT_LEAD'
              },
              reason: 'Roll-call unmarked past T+10m SLA',
              trigger: 'AUTO_ESCALATION'
            });
            current = applyAuditEvent(current, evt, rules);
            emitted.push(evt);
          }

          const latestGate = current.events[evId].rollCallGates[gateKey] || {};
          // Tier 3 breach at T+20m or session end
          if ((nowTs > session.assemblyTs + slaT3Ms || nowTs > session.endTs) && !latestGate.slaT3BreachedAt) {
            const evt = makeAuditEvent(current, 1, {
              ts: nowTs,
              actorId: 'SYSTEM',
              effectiveRole: 'SYSTEM',
              action: 'ROLL_CALL_SLA_BREACHED',
              targetId: `${updatedEv.id}::${gateKey}`,
              before: { gateState: latestGate.state || 'ESCALATED_T2' },
              after: { gateState: 'ESCALATED_T3', tier: 'TIER_3_CA_TEACHER' },
              payload: {
                eventId: updatedEv.id,
                gateKey,
                sessionId: session.id,
                scopeKey,
                tier: 'TIER_3_CA_TEACHER'
              },
              reason: 'Roll-call unmarked past T+20m / session end SLA',
              trigger: 'AUTO_ESCALATION'
            });
            current = applyAuditEvent(current, evt, rules);
            emitted.push(evt);
          }
        }
      }
    }

    // Auto-transition LIVE -> DEBRIEF_OPEN after latestEnd
    if (current.events[evId].status === 'LIVE' && nowTs > latestEnd) {
      const res = dispatch(
        current,
        { type: 'TRANSITION_EVENT', actorId: 'SYSTEM', eventId: evId, toStatus: 'DEBRIEF_OPEN', nowTs, reason: 'CLOCK_EVENT_ENDED' },
        rules
      );
      if (res.ok) {
        current = res.state;
        emitted.push(...res.events);
      }
    }
  }

  return { ok: true, state: current, events: emitted, error: null };
}

/**
 * Seed initial canonical state directly from Event Centre 2.0 CA_DATA + rules.json
 */
export function createInitialState(caData, rules) {
  const teams = {};
  for (const t of rules.constants.teams) {
    const rawTeam = (caData.TEAMS || []).find((rt) => rt.id === t.id);
    const leadIds = (rawTeam?.leads || []).map((s) => s.split(' ')[0]);
    teams[t.id] = {
      ...t,
      leadIds,
      standardRotationCount: 0,
      lastServedTs: 0
    };
  }

  const teamNameToId = {};
  for (const t of Object.values(teams)) {
    teamNameToId[t.name] = t.id;
  }

  const teachers = {};
  for (const tc of caData.TEACHERS || []) {
    teachers[tc.code] = {
      ...tc,
      isCaTeacher: tc.department === 'Courtesy Ambassadors' || tc.role.includes('CA Teacher')
    };
  }

  const members = {};
  for (const m of caData.MEMBERS || []) {
    const teamId = teamNameToId[m.team] || m.team;
    const isChair = m.role === '主席' || m.adminRole === 'Event Lead';
    const isCoLead = m.adminRole === 'Co-Lead' || m.role === '正隊長' || m.role === '副隊長';
    const coLeadRank = m.role === '正隊長' ? 1 : m.role === '副隊長' ? 2 : 0;
    members[m.id] = {
      id: m.id,
      cls: m.cls,
      no: m.no,
      form: parseFormFromClass(m.cls),
      name: m.name,
      teamId,
      teamName: m.team,
      role: m.role,
      isChair,
      isCoLead,
      coLeadRank,
      dualOfficeholder: m.id === '4B11', // Real verified Campus TV VP from Proposal & Review Notes
      status: 'ACTIVE',
      baselineAttendanceCount: m.attendanceCount || 0,
      baselineCoreFlag: m.adminRole === 'Core',
      campusTour: Boolean(m.campusTour),
      growthLogged: Boolean(m.growthLogged),
      ledEventCount: m.ledEvent ? 1 : 0,
      stats: {
        attended: 0,
        covering: 0,
        poolShifts: 0,
        coreDispatches: 0,
        unexcusedAbsences: 0,
        consecutiveNoShow: 0,
        rehabOnTimeStreak: 0,
        sickLeavesInTerm: 0,
        lateDropsInTerm: 0,
        lastDutyTs: 0
      },
      coreOverride: null
    };
  }

  const carryoverIssues = (caData.INITIAL_ISSUES || []).map((iss) => ({
    id: iss.id,
    sourceEventId: 'past-seed',
    sourceEventName: iss.eventName,
    category: iss.category,
    track: iss.category === '早會頒獎' ? 'Standard' : 'Special',
    venue: iss.category === '早會頒獎' ? '下禮堂' : '',
    keep: iss.keep,
    fix: iss.fix,
    authorId: iss.author,
    createdAt: Date.parse(`${iss.date}T00:00:00Z`) || 0,
    status: 'OPEN',
    resolvedByEventId: null,
    resolvedAt: null
  }));

  const credentials = {};
  const maskDisplay = rules.credentialPolicy?.maskDisplay || '••••••••';
  for (const tc of Object.values(teachers)) {
    const initialPwd = deriveDemoPassword(tc.code, 0);
    credentials[tc.code] = {
      accountCode: tc.code,
      targetRole: tc.isCaTeacher ? 'CA_TEACHER' : 'HOST_TEACHER',
      passwordMasked: maskDisplay,
      passwordFingerprint: computePasswordFingerprint(initialPwd),
      lastRotatedTs: 0,
      rotationCount: 0,
      mustChangeOnNextLogin: false,
      isCustomPassword: false
    };
  }
  for (const m of Object.values(members)) {
    const initialPwd = deriveDemoPassword(m.id, 0);
    credentials[m.id] = {
      accountCode: m.id,
      targetRole: m.isChair ? 'EVENT_LEAD' : m.isCoLead ? 'CO_LEAD' : 'MEMBER',
      passwordMasked: maskDisplay,
      passwordFingerprint: computePasswordFingerprint(initialPwd),
      lastRotatedTs: 0,
      rotationCount: 0,
      mustChangeOnNextLogin: false,
      isCustomPassword: false
    };
  }

  return {
    meta: { seq: 0, lastClockTs: 0 },
    teams,
    teachers,
    members,
    credentials,
    events: {},
    carryoverIssues,
    auditLog: []
  };
}
