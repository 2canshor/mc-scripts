// Agent API (/api/v1/*): scoped token authentication, lightweight queries, unit-level event patching,
// server-side guardrails (assignee & linked-row protection), automatic History snapshots, dry-run diffing,
// and idempotency. Shares the same D1 database and domain helpers as events-api.js.
import {
  GROUPS, MAX_EVENT, hex, sha, json, accountOf, newPassword, setPassword, dropAccount,
  codeOf, isCode, oneLeading, ensureTeachers, dropTeachers, unsealAll, settingOf,
  saveSetting, splitParas, units, stamp, trimLog, hkNow, hkToday,
  ensureEventTables, sessionOf, upgrade, importApplications
} from "./events-api.js";

const VALID_SCOPES = ["read", "events:write", "org:write", "teachers:credentials"];
const DEFAULT_SCOPES = ["read", "events:write", "org:write"];
const IDEM_TTL_MS = 24 * 3600e3;
const META_FIELDS = ["date", "name", "asmTime", "venue", "leading", "support", "lead", "remarks"];
const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;

let agentReady = null;
export function ensureAgentTables(db) {
  if (!agentReady) agentReady = db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS api_tokens (id TEXT PRIMARY KEY, name TEXT NOT NULL, hash TEXT NOT NULL UNIQUE, account TEXT NOT NULL, actor TEXT NOT NULL, scopes TEXT NOT NULL, created INTEGER NOT NULL, last_used INTEGER, expires INTEGER, revoked INTEGER NOT NULL DEFAULT 0)"),
    db.prepare("CREATE TABLE IF NOT EXISTS idempotency (key TEXT PRIMARY KEY, method TEXT NOT NULL, path TEXT NOT NULL, status INTEGER NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL)")
  ]).catch((e) => { agentReady = null; throw e; });
  return agentReady;
}

const bareSnap = (ev) => {
  const x = structuredClone(ev);
  delete x.log; delete x.upd; delete x.att; delete x.leave;
  return x;
};

const shortId = (prefix) => prefix + hex(crypto.getRandomValues(new Uint8Array(4)));

function syncAtt(ev, g, n) {
  ev.att = ev.att || {};
  const at = (ev.att[g] = ev.att[g] || {});
  const ts = (ev.tasks || []).filter((t) => !t.role && (t.to || []).includes(g) && !(t.to || []).includes("All") && (t.names || []).includes(n));
  const times = ts.map((t) => at[n + "\t" + t.id]);
  if (ts.length && times.every(Boolean)) at[n] = times.sort().slice(-1)[0];
  else delete at[n];
}

function summarizeEvent(ev, rev, deleted = false) {
  const liveTasks = (ev.tasks || []).filter((t) => !t.role);
  const unassigned = liveTasks.filter((t) => !(t.to || []).includes("All") && !(t.names || []).length).length;
  const scriptBlocks = (ev.rows || []).reduce((n, r) => n + (r.say || []).length, 0);
  const awardCount = Object.values(ev.awards || {}).reduce((n, l) => n + ((l && l.awards) || []).length, 0);
  return {
    id: ev.id, rev, deleted,
    date: ev.date || "", name: ev.name || "", asmTime: ev.asmTime || "", venue: ev.venue || "",
    lead: ev.lead || "", leading: ev.leading || [], support: ev.support || [],
    groups: (ev.groups || []).map((g) => g.name),
    counts: {
      rows: (ev.rows || []).length,
      tasks: liveTasks.length,
      unassigned_tasks: unassigned,
      script_blocks: scriptBlocks,
      awards: awardCount,
      guests: Array.isArray(ev.guests) ? ev.guests.length : 0
    }
  };
}

function stripSnaps(ev) {
  return { ...ev, log: (ev.log || []).map(({ snap, ...rest }) => ({ ...rest, has_snap: !!snap })) };
}

function diffUnits(oldEv, newEv) {
  const a = units(oldEv), b = units(newEv), changes = [];
  for (const k of new Set([...a.keys(), ...b.keys()])) {
    if (a.get(k) === b.get(k)) continue;
    changes.push({ unit: k, before: a.has(k) ? JSON.parse(a.get(k)) : null, after: b.has(k) ? JSON.parse(b.get(k)) : null });
  }
  return changes;
}

async function previewTeacherAccounts(env, oldEv, newEv) {
  const ca = ((await settingOf(env, "admins")) || []).map(codeOf);
  const newCodes = [...new Set([...((newEv && newEv.leading) || []), ...((newEv && newEv.support) || [])].map(codeOf))].filter((c) => isCode(c) && !ca.includes(c));
  const would_create = [];
  for (const c of newCodes) if (!(await accountOf(env, c))) would_create.push(c);

  const oldCodes = [...new Set([...((oldEv && oldEv.leading) || []), ...((oldEv && oldEv.support) || [])].map(codeOf))].filter((c) => isCode(c));
  const nowSet = new Set([...((newEv && newEv.leading) || []), ...((newEv && newEv.support) || [])].map(codeOf));
  const removed = oldCodes.filter((c) => !nowSet.has(c));
  const would_delete = [];
  if (removed.length) {
    const { results } = await env.DB.prepare("SELECT id, data FROM events WHERE deleted = 0").all();
    const stillNamed = new Set();
    for (const r of results) {
      if (oldEv && r.id === oldEv.id) continue;
      try { const e = JSON.parse(r.data); [...(e.leading || []), ...(e.support || [])].map(codeOf).forEach((c) => stillNamed.add(c)); } catch { /* skip */ }
    }
    for (const c of removed.filter((x) => !stillNamed.has(x))) {
      const x = await env.DB.prepare("SELECT id FROM xaccounts WHERE id = ? AND kind = 'teacher'").bind(c).first();
      if (x) would_delete.push(c);
    }
  }
  return { would_create, would_delete };
}

async function authAgent(request, env) {
  const m = /^Bearer (ec_live_[a-f0-9]{48,128})$/.exec(request.headers.get("authorization") || "");
  if (!m) return null;
  const row = await env.DB.prepare("SELECT * FROM api_tokens WHERE hash = ?").bind(await sha(m[1])).first();
  if (!row || row.revoked || (row.expires && row.expires < Date.now())) return null;
  let scopes = [];
  try { scopes = JSON.parse(row.scopes); } catch { scopes = []; }
  await env.DB.prepare("UPDATE api_tokens SET last_used = ? WHERE id = ?").bind(Date.now(), row.id).run();
  return { id: row.id, name: row.name, account: row.account, actor: row.actor, scopes, expires: row.expires };
}

const hasScope = (tok, scope) => Array.isArray(tok.scopes) && tok.scopes.includes(scope);

async function checkIdempotency(env, request, path) {
  const key = (request.headers.get("idempotency-key") || "").trim();
  if (!key) return null;
  if (key.length > 120) return { error: json({ error: "invalid idempotency-key" }, 400) };
  const row = await env.DB.prepare("SELECT method, path, status, body, created FROM idempotency WHERE key = ?").bind(key).first();
  if (row && Date.now() - row.created < IDEM_TTL_MS) {
    if (row.method !== request.method || row.path !== path) return { error: json({ error: "idempotency key reused for different request" }, 409) };
    return { replay: new Response(row.body, { status: row.status, headers: { "content-type": "application/json", "cache-control": "no-store", "x-idempotent-replay": "true" } }) };
  }
  return { key };
}

async function saveIdempotency(env, key, method, path, status, bodyObj) {
  if (!key) return;
  await env.DB.prepare("DELETE FROM idempotency WHERE created < ?").bind(Date.now() - IDEM_TTL_MS).run();
  await env.DB.prepare("INSERT OR REPLACE INTO idempotency (key, method, path, status, body, created) VALUES (?1, ?2, ?3, ?4, ?5, ?6)")
    .bind(key, method, path, status, JSON.stringify(bodyObj), Date.now()).run();
}

function applyOps(baseEv, ops, opts = {}) {
  const ev = structuredClone(baseEv);
  ev.groups = Array.isArray(ev.groups) ? ev.groups : [];
  ev.mcs = Array.isArray(ev.mcs) ? ev.mcs : [];
  ev.rows = Array.isArray(ev.rows) ? ev.rows : [];
  ev.tasks = Array.isArray(ev.tasks) ? ev.tasks : [];
  ev.awards = ev.awards && typeof ev.awards === "object" ? ev.awards : {};
  ev.att = ev.att && typeof ev.att === "object" ? ev.att : {};
  ev.leave = ev.leave && typeof ev.leave === "object" ? ev.leave : {};
  ev.roll = ev.roll && typeof ev.roll === "object" ? ev.roll : {};
  const allowAssignees = !!opts.allow_overwrite_assignees;

  for (let i = 0; i < ops.length; i++) {
    const op = ops[i];
    if (!op || typeof op !== "object" || typeof op.op !== "string") return { error: `ops[${i}]: missing op`, status: 400 };
    const allowThis = allowAssignees || !!op.allow_overwrite_assignees;

    switch (op.op) {
      case "set_meta": {
        const f = op.fields && typeof op.fields === "object" ? op.fields : op;
        for (const k of META_FIELDS) {
          if (f[k] === undefined) continue;
          if (k === "leading" || k === "support") {
            if (!Array.isArray(f[k])) return { error: `ops[${i}]: ${k} must be array`, status: 400 };
            ev[k] = f[k].map((x) => String(x || "").trim()).filter(Boolean);
          } else {
            ev[k] = String(f[k] ?? "");
          }
        }
        break;
      }
      case "add_group": {
        const name = String(op.name || "").trim();
        if (!GROUPS.includes(name)) return { error: `ops[${i}]: unknown group ${name}`, status: 400 };
        if (!ev.groups.some((g) => g.name === name)) {
          const g = { name };
          if (op.covers) g.covers = String(op.covers);
          if (op.since) g.since = String(op.since);
          if (op.acting) g.acting = String(op.acting);
          ev.groups.push(g);
        }
        break;
      }
      case "update_group": {
        const name = String(op.name || "").trim();
        const g = ev.groups.find((x) => x.name === name);
        if (!g) return { error: `ops[${i}]: group not on event: ${name}`, status: 404 };
        for (const k of ["covers", "since", "acting"]) {
          if (op[k] === undefined) continue;
          if (op[k] === null || op[k] === "") delete g[k];
          else g[k] = String(op[k]);
        }
        break;
      }
      case "remove_group": {
        const name = String(op.name || "").trim();
        const assignedTasks = ev.tasks.filter((t) => (t.to || []).includes(name) && (t.names || []).length);
        if (assignedTasks.length && !allowThis) {
          return { error: "guardrail_violation", detail: `group ${name} has ${assignedTasks.length} task(s) with assigned members; pass allow_overwrite_assignees: true to proceed`, status: 409 };
        }
        ev.groups = ev.groups.filter((g) => g.name !== name);
        if (op.remove_tasks) ev.tasks = ev.tasks.filter((t) => !(t.to || []).includes(name));
        break;
      }
      case "upsert_row": {
        const r = op.row && typeof op.row === "object" ? op.row : op;
        const id = String(r.id || shortId("r"));
        if (!ID_RE.test(id)) return { error: `ops[${i}]: invalid row id`, status: 400 };
        const existing = ev.rows.find((x) => x.id === id);
        if (existing) {
          if (r.time !== undefined) existing.time = String(r.time);
          if (r.title !== undefined) existing.title = String(r.title);
          if (r.place !== undefined) existing.place = String(r.place);
          if (r.remark !== undefined) existing.remark = String(r.remark);
        } else {
          const item = { id, time: String(r.time || ""), title: String(r.title || ""), place: String(r.place || ""), remark: String(r.remark || ""), say: [] };
          if (typeof op.index === "number" && op.index >= 0 && op.index <= ev.rows.length) ev.rows.splice(op.index, 0, item);
          else ev.rows.push(item);
        }
        break;
      }
      case "delete_row": {
        const id = String(op.id || "");
        const row = ev.rows.find((x) => x.id === id);
        if (!row) break;
        const linkedTasks = ev.tasks.filter((t) => t.row === id);
        const linkedSay = (row.say || []).length;
        if (op.relink_to) {
          const target = ev.rows.find((x) => x.id === String(op.relink_to) && x.id !== id);
          if (!target) return { error: `ops[${i}]: relink_to row not found`, status: 400 };
          linkedTasks.forEach((t) => { t.row = target.id; });
          target.say = [...(target.say || []), ...(row.say || [])];
        } else if ((linkedTasks.length || linkedSay) && !op.cascade) {
          return { error: "guardrail_violation", detail: `row ${id} has ${linkedTasks.length} linked task(s) and ${linkedSay} script block(s); pass relink_to or cascade: true`, status: 409 };
        } else if (op.cascade) {
          if (linkedTasks.some((t) => (t.names || []).length) && !allowThis) {
            return { error: "guardrail_violation", detail: `row ${id} has linked task(s) with assigned members; pass allow_overwrite_assignees: true`, status: 409 };
          }
          ev.tasks = ev.tasks.filter((t) => t.row !== id);
        }
        ev.rows = ev.rows.filter((x) => x.id !== id);
        break;
      }
      case "reorder_rows": {
        if (!Array.isArray(op.ids)) return { error: `ops[${i}]: ids must be array`, status: 400 };
        const map = new Map(ev.rows.map((r) => [r.id, r]));
        const next = [];
        for (const id of op.ids) { if (map.has(id)) { next.push(map.get(id)); map.delete(id); } }
        for (const r of map.values()) next.push(r);
        ev.rows = next;
        break;
      }
      case "upsert_task": {
        const t = op.task && typeof op.task === "object" ? op.task : op;
        const id = String(t.id || shortId("t"));
        if (!ID_RE.test(id)) return { error: `ops[${i}]: invalid task id`, status: 400 };
        const existing = ev.tasks.find((x) => x.id === id);
        if (existing) {
          if (t.names !== undefined) {
            if (!Array.isArray(t.names)) return { error: `ops[${i}]: names must be array`, status: 400 };
            const cleanNames = t.names.map((x) => String(x || "").trim()).filter(Boolean);
            const changed = JSON.stringify(existing.names || []) !== JSON.stringify(cleanNames);
            if (changed && (existing.names || []).length && !allowThis) {
              return { error: "guardrail_violation", detail: `task ${id} already has assignees (${existing.names.join(", ")}); pass allow_overwrite_assignees: true to modify`, status: 409 };
            }
            existing.names = cleanNames;
          }
          if (t.text !== undefined) existing.text = String(t.text);
          if (t.to !== undefined) {
            if (!Array.isArray(t.to)) return { error: `ops[${i}]: to must be array`, status: 400 };
            existing.to = t.to.map((x) => String(x));
          }
          if (t.row !== undefined) {
            if (t.row === null || t.row === "") delete existing.row;
            else {
              if (!ev.rows.some((r) => r.id === t.row)) return { error: `ops[${i}]: row ${t.row} not found`, status: 400 };
              existing.row = String(t.row); delete existing.date;
            }
          }
          if (t.date !== undefined) {
            if (t.date === null) delete existing.date;
            else { existing.date = String(t.date); delete existing.row; }
          }
          if (t.remark !== undefined) existing.remark = String(t.remark);
          if (t.role !== undefined) existing.role = !!t.role;
        } else {
          if (t.row && !ev.rows.some((r) => r.id === t.row)) return { error: `ops[${i}]: row ${t.row} not found`, status: 400 };
          const to = Array.isArray(t.to) ? t.to.map((x) => String(x)) : [];
          const names = Array.isArray(t.names) ? t.names.map((x) => String(x || "").trim()).filter(Boolean) : [];
          const item = { id, text: String(t.text || ""), to, names, remark: String(t.remark || "") };
          if (t.row) item.row = String(t.row);
          else item.date = String(t.date || "");
          if (t.role) item.role = true;
          ev.tasks.push(item);
        }
        break;
      }
      case "delete_task": {
        const id = String(op.id || "");
        const existing = ev.tasks.find((x) => x.id === id);
        if (!existing) break;
        if ((existing.names || []).length && !allowThis) {
          return { error: "guardrail_violation", detail: `task ${id} has assignees (${existing.names.join(", ")}); pass allow_overwrite_assignees: true to delete`, status: 409 };
        }
        ev.tasks = ev.tasks.filter((x) => x.id !== id);
        break;
      }
      case "reorder_tasks": {
        if (!Array.isArray(op.ids)) return { error: `ops[${i}]: ids must be array`, status: 400 };
        const map = new Map(ev.tasks.map((t) => [t.id, t]));
        const next = [];
        for (const id of op.ids) { if (map.has(id)) { next.push(map.get(id)); map.delete(id); } }
        for (const t of map.values()) next.push(t);
        ev.tasks = next;
        break;
      }
      case "set_script": {
        if (op.mcs !== undefined) {
          if (!Array.isArray(op.mcs)) return { error: `ops[${i}]: mcs must be array of [cls, name]`, status: 400 };
          ev.mcs = op.mcs.map((m) => Array.isArray(m) ? [String(m[0] || ""), String(m[1] || "")] : ["", String(m || "")]);
        }
        if (op.blocks_by_row !== undefined) {
          if (typeof op.blocks_by_row !== "object" || !op.blocks_by_row) return { error: `ops[${i}]: blocks_by_row must be object`, status: 400 };
          if (op.clear_unspecified) ev.rows.forEach((r) => { r.say = []; });
          for (const [rowId, blocks] of Object.entries(op.blocks_by_row)) {
            const row = ev.rows.find((r) => r.id === rowId);
            if (!row) return { error: `ops[${i}]: row ${rowId} not found`, status: 400 };
            if (!Array.isArray(blocks)) return { error: `ops[${i}]: blocks for ${rowId} must be array`, status: 400 };
            row.say = blocks.map((b) => {
              const type = ["line", "cue", "award", "guests"].includes(b.type) ? b.type : "cue";
              const id = String(b.id || shortId("s"));
              if (type === "line") return { id, type, sp: String(b.sp || ""), text: String(b.text || "") };
              if (type === "cue") return { id, type, text: String(b.text || "") };
              if (type === "award") return { id, type, list: String(b.list || "aw"), award: String(b.award || "") };
              return { id, type };
            });
          }
        }
        break;
      }
      case "upsert_say": {
        const row = ev.rows.find((r) => r.id === String(op.row || ""));
        if (!row) return { error: `ops[${i}]: row ${op.row} not found`, status: 400 };
        row.say = Array.isArray(row.say) ? row.say : [];
        const b = op.block && typeof op.block === "object" ? op.block : op;
        const id = String(b.id || shortId("s"));
        const type = ["line", "cue", "award", "guests"].includes(b.type) ? b.type : "cue";
        const item = type === "line" ? { id, type, sp: String(b.sp || ""), text: String(b.text || "") }
          : type === "cue" ? { id, type, text: String(b.text || "") }
            : type === "award" ? { id, type, list: String(b.list || "aw"), award: String(b.award || "") }
              : { id, type };
        const idx = row.say.findIndex((x) => x.id === id);
        if (idx >= 0) row.say[idx] = item;
        else if (typeof op.index === "number" && op.index >= 0 && op.index <= row.say.length) row.say.splice(op.index, 0, item);
        else row.say.push(item);
        break;
      }
      case "delete_say": {
        const id = String(op.id || "");
        ev.rows.forEach((r) => { if (Array.isArray(r.say)) r.say = r.say.filter((x) => x.id !== id); });
        break;
      }
      case "set_awards": {
        if (op.clear) { ev.awards = {}; break; }
        const listId = String(op.list_id || Object.keys(ev.awards)[0] || "aw");
        if (!ID_RE.test(listId)) return { error: `ops[${i}]: invalid list_id`, status: 400 };
        if (!Array.isArray(op.awards)) return { error: `ops[${i}]: awards must be array`, status: 400 };
        const awards = op.awards.map((a) => ({
          id: String(a.id || shortId("a")),
          award: String(a.award || ""),
          rows: (Array.isArray(a.rows) ? a.rows : []).map((r) => [String(r[0] || "").trim().toUpperCase(), String(r[1] || "").trim()])
        }));
        ev.awards = { [listId]: { name: String(op.name || "Participant List"), awards } };
        break;
      }
      case "upsert_award": {
        const listId = String(op.list_id || Object.keys(ev.awards)[0] || "aw");
        if (!ev.awards[listId]) ev.awards[listId] = { name: "Participant List", awards: [] };
        const a = op.award_item && typeof op.award_item === "object" ? op.award_item : op;
        const id = String(a.id || shortId("a"));
        const item = {
          id,
          award: String(a.award || ""),
          rows: (Array.isArray(a.rows) ? a.rows : []).map((r) => [String(r[0] || "").trim().toUpperCase(), String(r[1] || "").trim()])
        };
        const list = ev.awards[listId].awards;
        const idx = list.findIndex((x) => x.id === id);
        if (idx >= 0) list[idx] = item;
        else list.push(item);
        break;
      }
      case "delete_award": {
        const id = String(op.id || "");
        Object.values(ev.awards).forEach((l) => { if (l && Array.isArray(l.awards)) l.awards = l.awards.filter((x) => x.id !== id); });
        break;
      }
      case "set_guests": {
        if (op.guests === null) { ev.guests = null; break; }
        if (!Array.isArray(op.guests)) return { error: `ops[${i}]: guests must be array or null`, status: 400 };
        ev.guests = op.guests.map((g) => ({ id: String(g.id || shortId("g")), name: String(g.name || ""), role: String(g.role || "") }));
        break;
      }
      case "upsert_guest": {
        if (!Array.isArray(ev.guests)) ev.guests = [];
        const g = op.guest && typeof op.guest === "object" ? op.guest : op;
        const id = String(g.id || shortId("g"));
        const item = { id, name: String(g.name || ""), role: String(g.role || "") };
        const idx = ev.guests.findIndex((x) => x.id === id);
        if (idx >= 0) ev.guests[idx] = item;
        else ev.guests.push(item);
        break;
      }
      case "delete_guest": {
        const id = String(op.id || "");
        if (Array.isArray(ev.guests)) ev.guests = ev.guests.filter((x) => x.id !== id);
        break;
      }
      case "set_roll": {
        const kind = op.kind === "gu" ? "gu" : "aw";
        ev.roll[kind] = ev.roll[kind] || {};
        if (!op.entries || typeof op.entries !== "object") return { error: `ops[${i}]: entries must be object`, status: 400 };
        for (const [k, v] of Object.entries(op.entries)) {
          if (v) ev.roll[kind][k] = true;
          else delete ev.roll[kind][k];
        }
        break;
      }
      case "set_attendance": {
        const g = String(op.group || ""), n = String(op.member || ""), tid = String(op.task_id || "");
        if (!GROUPS.includes(g) || !n || !tid) return { error: `ops[${i}]: group, member, task_id required`, status: 400 };
        const at = (ev.att[g] = ev.att[g] || {});
        const key = n + "\t" + tid;
        if (op.done === false || op.done === null) delete at[key];
        else at[key] = typeof op.time === "string" && op.time ? op.time : hkNow().slice(-5);
        syncAtt(ev, g, n);
        break;
      }
      case "set_leave": {
        const g = String(op.group || ""), n = String(op.member || "");
        if (!GROUPS.includes(g) || !n) return { error: `ops[${i}]: group and member required`, status: 400 };
        ev.leave[g] = ev.leave[g] || {};
        if (op.on_leave) ev.leave[g][n] = true;
        else delete ev.leave[g][n];
        break;
      }
      default:
        return { error: `ops[${i}]: unsupported op ${op.op}`, status: 400 };
    }
  }
  return { ev: splitParas(ev) };
}

export async function handleAgentApi(request, env, url, path) {
  await ensureEventTables(env.DB);
  await ensureAgentTables(env.DB);

  // Token management: authenticated via a human Event Lead or Editor session (never by an agent token).
  if (path === "tokens" || /^tokens\/([A-Za-z0-9_-]{1,40})$/.test(path)) {
    const human = await sessionOf(request, env);
    if (!human || human.type !== "lead") return json({ error: "human Event Lead or Editor session required" }, 403);
    if (path === "tokens" && request.method === "GET") {
      const { results } = await env.DB.prepare("SELECT id, name, account, actor, scopes, created, last_used, expires, revoked FROM api_tokens ORDER BY created DESC").all();
      return json({ tokens: results.map((r) => ({ ...r, scopes: JSON.parse(r.scopes || "[]"), revoked: !!r.revoked })) });
    }
    if (path === "tokens" && request.method === "POST") {
      let body; try { body = await request.json(); } catch { return json({ error: "bad request" }, 400); }
      const name = String(body.name || "").trim().slice(0, 60);
      if (!name) return json({ error: "name required" }, 400);
      const scopes = Array.isArray(body.scopes) && body.scopes.length ? body.scopes.filter((s) => VALID_SCOPES.includes(s)) : DEFAULT_SCOPES;
      if (!scopes.length) return json({ error: "no valid scopes" }, 400);
      const actor = String(body.actor || (human.who ? `${human.who} (Agent)` : `${human.id} (Agent)`)).trim().slice(0, 50);
      const days = body.expires_days ? Math.max(1, Math.min(365, Number(body.expires_days))) : null;
      const expires = days ? Date.now() + days * 864e5 : null;
      const id = shortId("tok_");
      const raw = "ec_live_" + hex(crypto.getRandomValues(new Uint8Array(32)));
      await env.DB.prepare("INSERT INTO api_tokens (id, name, hash, account, actor, scopes, created, expires, revoked) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 0)")
        .bind(id, name, await sha(raw), human.id, actor, JSON.stringify(scopes), Date.now(), expires).run();
      return json({ id, name, account: human.id, actor, scopes, expires, token: raw }, 201);
    }
    const tm = /^tokens\/([A-Za-z0-9_-]{1,40})$/.exec(path);
    if (tm && request.method === "DELETE") {
      const r = await env.DB.prepare("UPDATE api_tokens SET revoked = 1 WHERE id = ?").bind(tm[1]).run();
      if (!r.meta || !r.meta.changes) return json({ error: "not found" }, 404);
      return json({ ok: true, id: tm[1], revoked: true });
    }
    return json({ error: "method not allowed" }, 405);
  }

  const tok = await authAgent(request, env);
  if (!tok) return json({ error: "unauthorized" }, 401);

  if (path === "me" && request.method === "GET") {
    return json(tok);
  }

  // Events list (lightweight summaries with filters)
  if (path === "events" && request.method === "GET") {
    if (!hasScope(tok, "read")) return json({ error: "forbidden", required_scope: "read" }, 403);
    const showDeleted = url.searchParams.get("deleted") === "1" || url.searchParams.get("deleted") === "true";
    const from = (url.searchParams.get("from") || "").trim();
    const to = (url.searchParams.get("to") || "").trim();
    const q = (url.searchParams.get("q") || "").trim().toLowerCase();
    const group = (url.searchParams.get("group") || "").trim();
    const teacher = codeOf(url.searchParams.get("teacher") || "");
    const lead = (url.searchParams.get("lead") || "").trim().toLowerCase();
    const { results } = await env.DB.prepare("SELECT id, data, deleted, seq FROM events WHERE deleted = ? ORDER BY seq DESC").bind(showDeleted ? 1 : 0).all();
    const events = [];
    for (const r of results) {
      let ev; try { ev = upgrade(JSON.parse(r.data)); } catch { continue; }
      if (from && (!ev.date || ev.date < from)) continue;
      if (to && (!ev.date || ev.date > to)) continue;
      if (group && !(ev.groups || []).some((g) => g.name === group)) continue;
      if (teacher && ![...(ev.leading || []), ...(ev.support || [])].map(codeOf).includes(teacher)) continue;
      if (lead && !String(ev.lead || "").toLowerCase().includes(lead)) continue;
      if (q) {
        const hay = [ev.id, ev.date, ev.name, ev.venue, ev.lead, ev.remarks, ...(ev.leading || []), ...(ev.support || [])].join(" ").toLowerCase();
        if (!hay.includes(q)) continue;
      }
      events.push(summarizeEvent(ev, r.seq, !!r.deleted));
    }
    events.sort((a, b) => (a.date || "99/99/99").localeCompare(b.date || "99/99/99") || a.name.localeCompare(b.name));
    return json({ events, count: events.length });
  }

  // Create new event
  if (path === "events" && request.method === "POST") {
    if (!hasScope(tok, "events:write")) return json({ error: "forbidden", required_scope: "events:write" }, 403);
    const dryRun = url.searchParams.get("dry_run") === "1" || url.searchParams.get("dry_run") === "true";
    const idem = dryRun ? null : await checkIdempotency(env, request, path);
    if (idem && idem.error) return idem.error;
    if (idem && idem.replay) return idem.replay;

    let body; try { body = await request.json(); } catch { return json({ error: "bad request" }, 400); }
    const date = String(body.date || "").trim();
    const name = String(body.name || "").trim();
    if (!name) return json({ error: "name required" }, 400);
    const id = body.id ? String(body.id).trim() : ("e" + (date.replace(/\//g, "") || hkToday().replace(/\//g, "")) + hex(crypto.getRandomValues(new Uint8Array(2))));
    if (!ID_RE.test(id)) return json({ error: "invalid id" }, 400);
    const exists = await env.DB.prepare("SELECT 1 FROM events WHERE id = ?").bind(id).first();
    if (exists) return json({ error: "conflict", detail: "event id already exists" }, 409);

    let ev = {
      id, v: 4, date, name,
      asmTime: String(body.asmTime || ""),
      venue: String(body.venue || ""),
      leading: Array.isArray(body.leading) ? body.leading.map((x) => String(x || "").trim()).filter(Boolean) : [],
      support: Array.isArray(body.support) ? body.support.map((x) => String(x || "").trim()).filter(Boolean) : [],
      lead: String(body.lead || ""),
      remarks: String(body.remarks || ""),
      groups: [], mcs: [], rows: [], tasks: [], awards: {}, guests: null, att: {}, leave: {}, roll: {},
      log: [], upd: {}
    };
    if (!body.preserve_teachers && (ev.leading.length || ev.support.length)) {
      const ca = ((await settingOf(env, "admins")) || []).map(codeOf);
      Object.assign(ev, oneLeading(ev.leading, ev.support, ca));
    }
    if (Array.isArray(body.ops) && body.ops.length) {
      const applied = applyOps(ev, body.ops, { allow_overwrite_assignees: true });
      if (applied.error) return json(applied, applied.status || 400);
      ev = applied.ev;
    }
    const summary = String(body.summary || "Created via Agent API").slice(0, 200);
    ev.log = [{ at: hkNow(), ts: Date.now(), who: tok.actor, what: summary }];
    ev.upd = stamp(null, ev, tok.actor);
    const preview = await previewTeacherAccounts(env, null, ev);
    if (dryRun) {
      return json({ dry_run: true, id, event: stripSnaps(ev), changes: diffUnits(null, ev), teacher_accounts_preview: preview });
    }
    const data = JSON.stringify(ev);
    if (data.length > MAX_EVENT) return json({ error: "too large" }, 413);
    const next = "(SELECT COALESCE(MAX(seq), 0) + 1 FROM events)";
    const saved = await env.DB.prepare("INSERT INTO events (id, data, deleted, updated, seq) VALUES (?1, ?2, 0, ?3, " + next + ") ON CONFLICT (id) DO NOTHING RETURNING seq")
      .bind(id, data, Date.now()).first();
    if (!saved) return json({ error: "conflict" }, 409);
    const made = await ensureTeachers(env, ev, tok.actor);
    const out = {
      id, rev: saved.seq, event: stripSnaps(ev),
      made: made.map((m) => (hasScope(tok, "teachers:credentials") ? m : { id: m.id }))
    };
    await saveIdempotency(env, idem && idem.key, request.method, path, 201, out);
    return json(out, 201);
  }

  // Single event routes
  const evMatch = /^events\/([A-Za-z0-9_-]{1,40})(?:\/(delete|restore|history|restore-snapshot))?$/.exec(path);
  if (evMatch) {
    const id = evMatch[1], sub = evMatch[2] || "";
    const row = await env.DB.prepare("SELECT id, data, deleted, updated, seq FROM events WHERE id = ?").bind(id).first();

    if (!sub && request.method === "GET") {
      if (!hasScope(tok, "read")) return json({ error: "forbidden", required_scope: "read" }, 403);
      if (!row) return json({ error: "not found" }, 404);
      const ev = upgrade(JSON.parse(row.data));
      const inc = (url.searchParams.get("include") || "").split(",").map((x) => x.trim());
      return json({ id: row.id, rev: row.seq, deleted: !!row.deleted, updated: row.updated, event: inc.includes("snapshots") ? ev : stripSnaps(ev) });
    }

    if (sub === "history" && request.method === "GET") {
      if (!hasScope(tok, "read")) return json({ error: "forbidden", required_scope: "read" }, 403);
      if (!row) return json({ error: "not found" }, 404);
      const ev = upgrade(JSON.parse(row.data));
      return json({ id, rev: row.seq, history: (ev.log || []).map(({ snap, ...rest }) => ({ ...rest, has_snap: !!snap })) });
    }

    if (sub === "restore-snapshot" && request.method === "POST") {
      if (!hasScope(tok, "events:write")) return json({ error: "forbidden", required_scope: "events:write" }, 403);
      if (!row || row.deleted) return json({ error: "not found" }, 404);
      let body; try { body = await request.json(); } catch { return json({ error: "bad request" }, 400); }
      const rev = Number(body.rev);
      if (Number.isFinite(rev) && rev !== row.seq) return json({ error: "conflict", rev: row.seq }, 409);
      const old = upgrade(JSON.parse(row.data));
      const entry = (old.log || []).find((e) => e.ts === Number(body.ts) && e.snap);
      if (!entry) return json({ error: "snapshot not found" }, 404);
      const nw = upgrade(structuredClone(entry.snap));
      nw.id = id; nw.v = 4;
      nw.att = old.att || {}; nw.leave = old.leave || {};
      nw.log = [{ at: hkNow(), ts: Date.now(), who: tok.actor, what: `Restored snapshot from ${entry.at}`, snap: bareSnap(old) }, ...(old.log || [])];
      trimLog(nw);
      nw.upd = stamp(old, nw, tok.actor);
      const dryRun = url.searchParams.get("dry_run") === "1" || url.searchParams.get("dry_run") === "true";
      if (dryRun) return json({ dry_run: true, id, rev: row.seq, changes: diffUnits(old, nw), teacher_accounts_preview: await previewTeacherAccounts(env, old, nw) });
      const next = "(SELECT COALESCE(MAX(seq), 0) + 1 FROM events)";
      const saved = await env.DB.prepare("UPDATE events SET data = ?1, updated = ?2, seq = " + next + " WHERE id = ?3 AND seq = ?4 RETURNING seq")
        .bind(JSON.stringify(nw), Date.now(), id, row.seq).first();
      if (!saved) return json({ error: "conflict" }, 409);
      const made = await ensureTeachers(env, nw, tok.actor), gone = await dropTeachers(env, old, nw);
      return json({ id, rev: saved.seq, event: stripSnaps(nw), made: made.map((m) => (hasScope(tok, "teachers:credentials") ? m : { id: m.id })), gone });
    }

    if (sub === "delete" && request.method === "POST") {
      if (!hasScope(tok, "events:write")) return json({ error: "forbidden", required_scope: "events:write" }, 403);
      if (!row || row.deleted) return json({ error: "not found" }, 404);
      const old = upgrade(JSON.parse(row.data));
      const dryRun = url.searchParams.get("dry_run") === "1" || url.searchParams.get("dry_run") === "true";
      if (dryRun) return json({ dry_run: true, id, rev: row.seq, would_delete: true, teacher_accounts_preview: await previewTeacherAccounts(env, old, null) });
      const next = "(SELECT COALESCE(MAX(seq), 0) + 1 FROM events)";
      const saved = await env.DB.prepare("UPDATE events SET deleted = 1, updated = ?1, seq = " + next + " WHERE id = ?2 AND seq = ?3 RETURNING seq")
        .bind(Date.now(), id, row.seq).first();
      if (!saved) return json({ error: "conflict" }, 409);
      const gone = await dropTeachers(env, old, null);
      return json({ id, rev: saved.seq, deleted: true, gone });
    }

    if (sub === "restore" && request.method === "POST") {
      if (!hasScope(tok, "events:write")) return json({ error: "forbidden", required_scope: "events:write" }, 403);
      if (!row || !row.deleted) return json({ error: "not found" }, 404);
      const ev = upgrade(JSON.parse(row.data));
      ev.log = [{ at: hkNow(), ts: Date.now(), who: tok.actor, what: "Restored from Recently Deleted" }, ...(ev.log || [])];
      trimLog(ev);
      ev.upd = stamp(null, ev, tok.actor);
      const next = "(SELECT COALESCE(MAX(seq), 0) + 1 FROM events)";
      const saved = await env.DB.prepare("UPDATE events SET data = ?1, deleted = 0, updated = ?2, seq = " + next + " WHERE id = ?3 AND seq = ?4 RETURNING seq")
        .bind(JSON.stringify(ev), Date.now(), id, row.seq).first();
      if (!saved) return json({ error: "conflict" }, 409);
      const made = await ensureTeachers(env, ev, tok.actor);
      return json({ id, rev: saved.seq, deleted: false, event: stripSnaps(ev), made: made.map((m) => (hasScope(tok, "teachers:credentials") ? m : { id: m.id })) });
    }

    if (!sub && request.method === "PATCH") {
      if (!hasScope(tok, "events:write")) return json({ error: "forbidden", required_scope: "events:write" }, 403);
      if (!row || row.deleted) return json({ error: "not found" }, 404);
      const dryRun = url.searchParams.get("dry_run") === "1" || url.searchParams.get("dry_run") === "true";
      const idem = dryRun ? null : await checkIdempotency(env, request, path);
      if (idem && idem.error) return idem.error;
      if (idem && idem.replay) return idem.replay;

      let body; try { body = await request.json(); } catch { return json({ error: "bad request" }, 400); }
      const expectedRev = Number(body.rev);
      if (!Number.isFinite(expectedRev)) return json({ error: "rev required" }, 400);
      if (expectedRev !== row.seq) return json({ error: "conflict", rev: row.seq }, 409);
      if (!Array.isArray(body.ops) || !body.ops.length) return json({ error: "ops array required" }, 400);

      const old = upgrade(JSON.parse(row.data));
      const applied = applyOps(old, body.ops, { allow_overwrite_assignees: !!body.allow_overwrite_assignees });
      if (applied.error) return json(applied, applied.status || 400);
      const nw = applied.ev;
      if (Object.keys(nw.awards || {}).length > Math.max(1, Object.keys(old.awards || {}).length)) return json({ error: "one list" }, 400);

      const changes = diffUnits(old, nw);
      const preview = await previewTeacherAccounts(env, old, nw);
      if (dryRun) {
        return json({ dry_run: true, id, rev: row.seq, changes, teacher_accounts_preview: preview });
      }
      if (!changes.length) {
        return json({ id, rev: row.seq, unchanged: true, changes: [], event: stripSnaps(old) });
      }

      const summary = String(body.summary || `Updated via Agent API (${body.ops.map((o) => o.op).join(", ")})`).slice(0, 200);
      nw.log = [{ at: hkNow(), ts: Date.now(), who: tok.actor, what: summary, snap: bareSnap(old) }, ...(old.log || [])];
      trimLog(nw);
      nw.upd = stamp(old, nw, tok.actor);
      const data = JSON.stringify(nw);
      if (data.length > MAX_EVENT) return json({ error: "too large" }, 413);

      const next = "(SELECT COALESCE(MAX(seq), 0) + 1 FROM events)";
      const saved = await env.DB.prepare("UPDATE events SET data = ?1, updated = ?2, seq = " + next + " WHERE id = ?3 AND seq = ?4 RETURNING seq")
        .bind(data, Date.now(), id, expectedRev).first();
      if (!saved) return json({ error: "conflict" }, 409);
      const made = await ensureTeachers(env, nw, tok.actor);
      const gone = await dropTeachers(env, old, nw);
      const out = {
        id, rev: saved.seq, changes,
        event: stripSnaps(nw),
        made: made.map((m) => (hasScope(tok, "teachers:credentials") ? m : { id: m.id })),
        gone
      };
      await saveIdempotency(env, idem && idem.key, request.method, path, 200, out);
      return json(out);
    }
  }

  // Teachers lookup: CA Editor check, existing account check, event count, Template B guidance
  if (path === "teachers" && request.method === "GET") {
    if (!hasScope(tok, "read")) return json({ error: "forbidden", required_scope: "read" }, 403);
    const wantRaw = (url.searchParams.get("codes") || "").trim();
    const want = wantRaw ? wantRaw.split(/[,，\s]+/).map(codeOf).filter(Boolean) : [];
    const includePw = url.searchParams.get("include_password") === "1" || url.searchParams.get("include_password") === "true";
    if (includePw && !hasScope(tok, "teachers:credentials")) return json({ error: "forbidden", required_scope: "teachers:credentials" }, 403);

    const admins = ((await settingOf(env, "admins")) || []).map(codeOf);
    const { results: xrows } = await env.DB.prepare("SELECT id, code, created FROM xaccounts WHERE kind = 'teacher'").all();
    const xmap = new Map(xrows.map((x) => [codeOf(x.code || x.id), x]));
    const { results: evRows } = await env.DB.prepare("SELECT id, data FROM events WHERE deleted = 0").all();
    const byTeacher = new Map();
    for (const r of evRows) {
      let ev; try { ev = upgrade(JSON.parse(r.data)); } catch { continue; }
      for (const c of new Set([...(ev.leading || []), ...(ev.support || [])].map(codeOf))) {
        if (!c) continue;
        if (!byTeacher.has(c)) byTeacher.set(c, []);
        byTeacher.get(c).push({ id: ev.id, date: ev.date || "", name: ev.name || "" });
      }
    }
    const vault = includePw ? await unsealAll(env) : {};
    const codes = want.length ? want : [...new Set([...admins, ...xmap.keys(), ...byTeacher.keys()])].sort();
    const teachers = codes.map((c) => {
      const evs = (byTeacher.get(c) || []).sort((a, b) => a.date.localeCompare(b.date));
      const isCa = admins.includes(c);
      const hasAcct = xmap.has(c);
      return {
        code: c,
        valid_code: isCode(c),
        is_ca_editor: isCa,
        has_account: hasAcct,
        event_count: evs.length,
        needs_template_b: !isCa && isCode(c) && (!hasAcct || evs.length <= 1),
        events: evs,
        ...(includePw && hasAcct ? { password: vault[c] || null } : {})
      };
    });
    return json({ teachers });
  }

  // Org: rosters, chairs, admins, active stand-ins, applications status
  if (path === "org" && request.method === "GET") {
    if (!hasScope(tok, "read")) return json({ error: "forbidden", required_scope: "read" }, 403);
    const rosters = (await settingOf(env, "rosters")) || {};
    const chairs = (await settingOf(env, "chairs")) || [];
    const admins = (await settingOf(env, "admins")) || [];
    const apps = (await settingOf(env, "applications")) || null;
    const { results: standins } = await env.DB.prepare("SELECT id, grp, person, until, created, by FROM xaccounts WHERE kind = 'standin' AND until > ?").bind(Date.now()).all();
    return json({ rosters, chairs, admins, standins, applications: apps ? { url: apps.url || "", error: !!apps.error, last_sync: apps.at || 0 } : null });
  }
  if (path === "org" && request.method === "PATCH") {
    if (!hasScope(tok, "org:write")) return json({ error: "forbidden", required_scope: "org:write" }, 403);
    let body; try { body = await request.json(); } catch { return json({ error: "bad request" }, 400); }
    const updated = [];
    for (const k of ["rosters", "chairs", "admins"]) {
      if (body[k] === undefined) continue;
      const text = JSON.stringify(body[k]);
      if (text.length > 200000) return json({ error: "too large" }, 413);
      await saveSetting(env, k, body[k]);
      updated.push(k);
    }
    return json({ ok: true, updated });
  }

  // Applications force sync
  if (path === "applications/sync" && request.method === "POST") {
    if (!hasScope(tok, "org:write")) return json({ error: "forbidden", required_scope: "org:write" }, 403);
    const r = await importApplications(env, true);
    if (!r) return json({ ok: false, error: "no applications sheet configured" }, 400);
    return json(r.error ? r : { ok: true, added: r.added || 0 }, r.error ? 400 : 200);
  }

  // Stand-in management
  if (path === "standin" && (request.method === "POST" || request.method === "DELETE")) {
    if (!hasScope(tok, "org:write")) return json({ error: "forbidden", required_scope: "org:write" }, 403);
    let body; try { body = await request.json(); } catch { return json({ error: "bad request" }, 400); }
    const g = String(body.group || "");
    if (!GROUPS.includes(g)) return json({ error: "unknown group" }, 400);
    const id = g + " Stand-in";
    if (request.method === "DELETE") { await dropAccount(env, id); return json({ ok: true, id }); }
    const r = ((await settingOf(env, "rosters")) || {})[g] || {}, person = String(body.person || "");
    if (!(r.people || []).some((p) => p.name === person)) return json({ error: "person not in group roster" }, 400);
    const row = await env.DB.prepare("SELECT data FROM events WHERE id = ? AND deleted = 0").bind(String(body.event || "")).first();
    const ev = row ? upgrade(JSON.parse(row.data)) : null;
    if (!ev || !ev.date || ev.date < hkToday() || !(ev.groups || []).some((x) => x.name === g)) return json({ error: "no duty" }, 400);
    const [y, mo, d] = ev.date.split("/").map(Number), until = Date.UTC(2000 + y, mo - 1, d, 15, 59, 59, 999);
    await dropAccount(env, id);
    const pw = newPassword();
    await env.DB.prepare("INSERT INTO xaccounts (id, kind, grp, person, until, created, by) VALUES (?1, 'standin', ?2, ?3, ?4, ?5, ?6)")
      .bind(id, g, person, until, Date.now(), tok.actor).run();
    await setPassword(env, id, pw);
    return json({ id, group: g, person, until, password: pw });
  }

  // Feedback read
  if (path === "feedback" && request.method === "GET") {
    if (!hasScope(tok, "read")) return json({ error: "forbidden", required_scope: "read" }, 403);
    const eventId = (url.searchParams.get("event") || "").trim();
    if (!eventId) return json({ error: "event query param required" }, 400);
    const { results } = await env.DB.prepare("SELECT who, role, grp, name, date, data, at FROM feedback WHERE event = ? ORDER BY at").bind(eventId).all();
    return json({ event: eventId, answers: results.map((r) => ({ ...r, data: JSON.parse(r.data) })) });
  }

  return json({ error: "not found" }, 404);
}
