#!/usr/bin/env node
// Event Centre CLI (ec): zero-dependency Node 22+ client for /api/v1/*.
// Token lookup order: EVENT_CENTRE_TOKEN env -> macOS Keychain -> ~/.config/event-centre/token.
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync, spawn } from "node:child_process";

const DEFAULT_URL = "https://event-centre.tmcssca.workers.dev";
const KEYCHAIN_SERVICE = "event-centre-cli";
const KEYCHAIN_ACCOUNT = "default";
const CONFIG_DIR = path.join(os.homedir(), ".config", "event-centre");
const TOKEN_FILE = path.join(CONFIG_DIR, "token");
const BACKUP_DIR = path.join(os.homedir(), ".cache", "event-centre", "backups");

const HELP = `Event Centre CLI (ec)

Usage:
  ec <command> [subcommand] [args] [flags]

Global flags:
  --url <base>        Override Event Centre URL (env: EVENT_CENTRE_URL)
  --json              Force JSON output (default when stdout is not a TTY)
  --dry-run           Preview changes and teacher-account impact without saving
  -h, --help          Show help

Commands:
  auth login [--name <n>] [--actor <a>] [--scopes <s,...>] [--no-open]
                                            One-click authorize in your signed-in Event Centre browser
  auth login --token-stdin                  Save an ec_live_ token directly
  auth setup [--actor "<name>"]             Interactive password sign-in and token setup
  auth bootstrap --name <n> [options]       Non-interactive sign-in via --password-stdin
    --account "Event Lead" --actor "<name>" --scopes read,events:write,org:write --password-stdin
  auth status                               Verify current token and scopes
  auth logout                               Remove saved local token
  auth tokens list|revoke <id> --password-stdin [--account "Event Lead"]

  events list [--from YY/MM/DD] [--to YY/MM/DD] [--q <text>] [--group <g>] [--teacher <code>] [--lead <name>] [--deleted]
  event get <id> [--fields meta,rundown,tasks,docs,att,log] [--snapshots]
  event create --date YY/MM/DD --name <n> [--id <id>] [--time HH:MM] [--venue <v>] [--lead <chair>]
               [--leading A,B] [--support C,D] [--remarks <text>] [--preserve-teachers] [--summary <s>]
  event meta <id> [--date ...] [--name ...] [--time ...] [--venue ...] [--lead ...] [--leading ...]
             [--support ...] [--remarks ...] [--summary <s>] [--rev <n>]
  event patch <id> (--ops '<json>' | --ops-file <file>) [--summary <s>] [--rev <n>]
              [--allow-overwrite-assignees] [--backup [file]]
  event delete <id>
  event restore <id>
  event history <id>
  event rollback <id> --ts <timestamp> [--rev <n>]

  group add <event-id> <group-name> [--covers <g>] [--since <d>] [--acting <name>] [--summary <s>]
  group remove <event-id> <group-name> [--remove-tasks] [--allow-overwrite-assignees] [--summary <s>]

  rundown add <event-id> --time HH:MM --title <t> [--id <rid>] [--place <p>] [--remark <r>] [--index <n>] [--summary <s>]
  rundown update <event-id> <row-id> [--time ...] [--title ...] [--place ...] [--remark ...] [--summary <s>]
  rundown delete <event-id> <row-id> [--relink-to <rid> | --cascade] [--allow-overwrite-assignees] [--summary <s>]

  task add <event-id> --group <g|All> --text <t> [--id <tid>] [--row <rid> | --date YY/MM/DD] [--remark <r>] [--role] [--summary <s>]
  task update <event-id> <task-id> [--text ...] [--group ...] [--row ... | --date ...] [--remark ...] [--names a,b] [--allow-overwrite-assignees] [--summary <s>]
  task delete <event-id> <task-id> [--allow-overwrite-assignees] [--summary <s>]

  script set <event-id> --file <json> [--clear-unspecified] [--summary <s>]
  awards set <event-id> --file <json|csv> [--name <title>] [--summary <s>]
  guests set <event-id> --file <json|csv> [--summary <s>]

  teachers check [CODE...] [--include-password]
  org get
  org patch --file <json>
  org sync-applications
  standin set --group <g> --person <name> --event <id>
  standin clear --group <g>
  feedback get <event-id>
  backup [--out <file>]
  raw <METHOD> <v1-path> [--data '<json>' | --file <json>]

Exit codes: 0 ok, 2 usage/guardrail, 3 auth/scope, 4 rev conflict, 5 network/server
`;

function parseArgs(argv) {
  const pos = [], flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--") { pos.push(...argv.slice(i + 1)); break; }
    if (a === "-h" || a === "--help") { flags.help = true; continue; }
    if (a.startsWith("--")) {
      const eq = a.indexOf("=");
      if (eq > 0) {
        flags[a.slice(2, eq)] = a.slice(eq + 1);
      } else {
        const k = a.slice(2);
        const next = argv[i + 1];
        if (next === undefined || next.startsWith("--")) flags[k] = true;
        else { flags[k] = next; i++; }
      }
    } else {
      pos.push(a);
    }
  }
  return { pos, flags };
}

function readStdin() {
  return fs.readFileSync(0, "utf8").trim();
}

function readPasswordPrompt(promptText) {
  if (!process.stdin.isTTY) return readStdin();
  return new Promise((resolve) => {
    process.stderr.write(promptText);
    const stdin = process.stdin;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let buf = "";
    const onData = (ch) => {
      if (ch === "\u0003") { stdin.setRawMode(false); process.stderr.write("\n"); process.exit(130); }
      if (ch === "\r" || ch === "\n") {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener("data", onData);
        process.stderr.write("\n");
        resolve(buf.trim());
        return;
      }
      if (ch === "\u007f" || ch === "\b") { buf = buf.slice(0, -1); return; }
      buf += ch;
    };
    stdin.on("data", onData);
  });
}

function openBrowser(url) {
  try {
    const cmd = process.platform === "darwin" ? "open" : process.platform === "win32" ? "cmd" : "xdg-open";
    const args = process.platform === "win32" ? ["/c", "start", "", url] : [url];
    const p = spawn(cmd, args, { detached: true, stdio: "ignore" });
    p.unref();
    return true;
  } catch { return false; }
}

async function webLogin(flags) {
  const state = crypto.randomBytes(16).toString("hex");
  const name = String(flags.name || `ec-${os.hostname()}`).slice(0, 60);
  const scopes = listFlag(flags.scopes) || ["read", "events:write", "org:write", "teachers:credentials"];
  const timeoutMs = Math.max(15000, (Number(flags.timeout) || 180) * 1000);

  let finish, failAuth;
  const done = new Promise((res, rej) => { finish = res; failAuth = rej; });

  const html = (title, body) => `<!doctype html><html lang="zh-Hant-HK"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:17px/1.5 -apple-system,BlinkMacSystemFont,sans-serif;background:#f5f5f7;color:#1d1d1f}@media(prefers-color-scheme:dark){body{background:#111;color:#f5f5f7}}main{max-width:420px;padding:32px;text-align:center}h1{font-size:22px;margin:0 0 8px;font-weight:600}p{margin:0;opacity:.7}</style></head><body><main><h1>${title}</h1><p>${body}</p></main></body></html>`;

  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, "http://127.0.0.1");
    if (req.method === "POST" && u.pathname === "/callback") {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const raw = Buffer.concat(chunks).toString("utf8");
      let data = {};
      if ((req.headers["content-type"] || "").includes("application/json")) {
        try { data = JSON.parse(raw); } catch { data = {}; }
      } else {
        data = Object.fromEntries(new URLSearchParams(raw).entries());
      }
      if (data.state !== state || !String(data.token || "").startsWith("ec_live_")) {
        res.writeHead(400, { "content-type": "text/html; charset=utf-8" });
        res.end(html("授權無效", "狀態碼或憑證不正確，請重新執行 ec auth login。"));
        return;
      }
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(html("已授權 Event Centre CLI", "憑證已安全儲存至本機，你可以關閉此分頁。"));
      finish({ token: String(data.token), id: data.id || "", name: data.name || name, actor: data.actor || "" });
      return;
    }
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("Not found");
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const qs = new URLSearchParams({ cli_auth: "1", port: String(port), state, name, scopes: scopes.join(",") });
  if (flags.actor) qs.set("actor", String(flags.actor));
  const authUrl = `${baseUrl(flags)}/?${qs.toString()}`;

  const opened = flags["no-open"] ? false : openBrowser(authUrl);
  process.stderr.write(`${opened ? "Opened browser to authorize" : "Open to authorize"}: ${authUrl}\n`);

  const timer = setTimeout(() => failAuth(new Error("timed out waiting for browser authorization")), timeoutMs);
  try {
    const result = await done;
    clearTimeout(timer);
    server.closeAllConnections();
    server.close();
    const where = saveToken(result.token);
    const me = await api(flags, "GET", "me", { tokenOverride: result.token });
    return { ok: true, stored_in: where, token: me };
  } catch (e) {
    clearTimeout(timer);
    server.closeAllConnections();
    server.close();
    fail(5, { error: "web_auth_failed", detail: e.message });
  }
}

function loadToken() {
  if (process.env.EVENT_CENTRE_TOKEN) return process.env.EVENT_CENTRE_TOKEN.trim();
  try {
    const t = fs.readFileSync(TOKEN_FILE, "utf8").trim();
    if (t) return t;
  } catch { /* fall through */ }
  if (process.platform === "darwin") {
    try {
      const t = execFileSync("security", ["find-generic-password", "-s", KEYCHAIN_SERVICE, "-a", KEYCHAIN_ACCOUNT, "-w"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
      if (t) return t;
    } catch { /* none */ }
  }
  return "";
}

function saveToken(token) {
  fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  fs.writeFileSync(TOKEN_FILE, token + "\n", { mode: 0o600 });
  if (process.platform === "darwin") {
    try { execFileSync("security", ["add-generic-password", "-U", "-s", KEYCHAIN_SERVICE, "-a", KEYCHAIN_ACCOUNT, "-w", token], { stdio: "ignore" }); } catch { /* file already saved */ }
  }
  return TOKEN_FILE;
}

function deleteSavedToken() {
  let removed = [];
  if (process.platform === "darwin") {
    try { execFileSync("security", ["delete-generic-password", "-s", KEYCHAIN_SERVICE, "-a", KEYCHAIN_ACCOUNT], { stdio: "ignore" }); removed.push("keychain"); } catch { /* ignore */ }
  }
  if (fs.existsSync(TOKEN_FILE)) { fs.unlinkSync(TOKEN_FILE); removed.push(TOKEN_FILE); }
  return removed;
}

function baseUrl(flags) {
  return String(flags.url || process.env.EVENT_CENTRE_URL || DEFAULT_URL).replace(/\/+$/, "");
}

function fail(code, obj) {
  process.stderr.write(JSON.stringify(obj) + "\n");
  process.exit(code);
}

function emit(data, flags) {
  const asJson = flags.json || !process.stdout.isTTY;
  if (asJson) {
    process.stdout.write(JSON.stringify(data, null, 2) + "\n");
    return;
  }
  if (data && Array.isArray(data.events)) {
    if (!data.events.length) { console.log("No events found."); return; }
    for (const e of data.events) {
      const c = e.counts || {};
      console.log(`${e.date || "--------"}  ${e.id.padEnd(14)}  ${e.name}  [rev ${e.rev}, rows ${c.rows ?? 0}, tasks ${c.tasks ?? 0}, open ${c.unassigned_tasks ?? 0}]`);
    }
    return;
  }
  if (data && Array.isArray(data.teachers)) {
    for (const t of data.teachers) {
      const tag = t.is_ca_editor ? "CA Editor" : t.has_account ? `Account (${t.event_count} events)` : `No account (${t.event_count} events)`;
      const tb = t.needs_template_b ? "  [Template B]" : "";
      const pw = t.password ? `  pw=${t.password}` : "";
      console.log(`${t.code.padEnd(6)}  ${tag}${tb}${pw}`);
    }
    return;
  }
  console.log(JSON.stringify(data, null, 2));
}

function exitForStatus(status, body) {
  if (status === 401 || status === 403) return 3;
  if (status === 409) return body && body.error === "guardrail_violation" ? 2 : 4;
  if (status >= 400 && status < 500) return 2;
  return 5;
}

async function req(url, opts = {}) {
  let res;
  try {
    res = await fetch(url, opts);
  } catch (e) {
    fail(5, { error: "network", detail: e.message });
  }
  const text = await res.text();
  let body;
  try { body = text ? JSON.parse(text) : {}; } catch { body = { raw: text }; }
  if (!res.ok) fail(exitForStatus(res.status, body), { status: res.status, ...body });
  return body;
}

async function api(flags, method, v1Path, { body, dryRun, idempotencyKey, tokenOverride } = {}) {
  const token = tokenOverride || loadToken();
  if (!token) fail(3, { error: "missing token", hint: "Set EVENT_CENTRE_TOKEN or run `ec auth login --token-stdin`" });
  const sep = v1Path.includes("?") ? "&" : "?";
  const fullUrl = `${baseUrl(flags)}/api/v1/${v1Path}${dryRun ? `${sep}dry_run=1` : ""}`;
  const headers = { authorization: `Bearer ${token}` };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (idempotencyKey) headers["idempotency-key"] = idempotencyKey;
  return req(fullUrl, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
}

async function humanLogin(flags, account, password) {
  const r = await req(`${baseUrl(flags)}/api/login`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-page": "4" },
    body: JSON.stringify({ account, password })
  });
  return r.token;
}

async function humanLogout(flags, token) {
  try {
    await fetch(`${baseUrl(flags)}/api/logout`, { method: "POST", headers: { authorization: `Bearer ${token}`, "x-page": "4" } });
  } catch { /* ignore */ }
}

function splitCsvLine(line) {
  const out = []; let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ",") { out.push(cur.trim()); cur = ""; }
    else cur += c;
  }
  out.push(cur.trim());
  return out;
}

function parseCsv(text) {
  return text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map(splitCsvLine);
}

function listFlag(v) {
  if (v === undefined || v === true) return undefined;
  return String(v).split(/[,，]/).map((x) => x.trim()).filter(Boolean);
}

async function patchWithAutoRev(flags, id, ops, summary, extra = {}) {
  let rev = flags.rev !== undefined ? Number(flags.rev) : null;
  let beforeSnap = null;
  if (rev === null || flags.backup) {
    const cur = await api(flags, "GET", `events/${encodeURIComponent(id)}`);
    if (rev === null) rev = cur.rev;
    beforeSnap = cur;
  }
  if (flags.backup && !flags["dry-run"]) {
    const outPath = typeof flags.backup === "string"
      ? flags.backup
      : path.join(BACKUP_DIR, `${id}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(beforeSnap, null, 2) + "\n");
  }
  const idemKey = flags["dry-run"] ? undefined : (flags["idempotency-key"] || `ec-${crypto.randomUUID()}`);
  return api(flags, "PATCH", `events/${encodeURIComponent(id)}`, {
    dryRun: !!flags["dry-run"],
    idempotencyKey: idemKey,
    body: {
      rev,
      summary: summary || undefined,
      allow_overwrite_assignees: !!flags["allow-overwrite-assignees"] || !!extra.allow_overwrite_assignees,
      ops
    }
  });
}

async function main() {
  const { pos, flags } = parseArgs(process.argv.slice(2));
  if (flags.help || !pos.length) { console.log(HELP); return; }
  const [cmd, sub, ...rest] = pos;

  if (cmd === "auth") {
    if (sub === "login") {
      if (flags["token-stdin"] || flags.token) {
        const token = flags["token-stdin"] ? readStdin() : String(flags.token || "");
        if (!token.startsWith("ec_live_")) fail(2, { error: "expected ec_live_ token via --token-stdin" });
        const where = saveToken(token);
        const me = await api(flags, "GET", "me", { tokenOverride: token });
        emit({ ok: true, stored_in: where, token: me }, flags);
        return;
      }
      emit(await webLogin(flags), flags);
      return;
    }
    if (sub === "setup" || sub === "bootstrap") {
      const account = String(flags.account || "Event Lead");
      const name = String(flags.name || `ec-${os.hostname()}`);
      const password = flags["password-stdin"]
        ? readStdin()
        : (process.env.EVENT_CENTRE_PASSWORD || (sub === "setup" ? await readPasswordPrompt(`${account} password: `) : ""));
      if (!password) fail(2, { error: "provide password via `ec auth login`, `ec auth setup`, or --password-stdin" });
      const humanTok = await humanLogin(flags, account, password);
      try {
        const scopes = listFlag(flags.scopes) || (sub === "setup" ? ["read", "events:write", "org:write", "teachers:credentials"] : undefined);
        const minted = await req(`${baseUrl(flags)}/api/v1/tokens`, {
          method: "POST",
          headers: { authorization: `Bearer ${humanTok}`, "content-type": "application/json" },
          body: JSON.stringify({
            name,
            actor: flags.actor || undefined,
            scopes: scopes && scopes.length ? scopes : undefined,
            expires_days: flags["expires-days"] ? Number(flags["expires-days"]) : undefined
          })
        });
        const where = saveToken(minted.token);
        emit({ ok: true, stored_in: where, id: minted.id, name: minted.name, actor: minted.actor, scopes: minted.scopes, expires: minted.expires }, flags);
      } finally {
        await humanLogout(flags, humanTok);
      }
      return;
    }
    if (sub === "status") {
      emit(await api(flags, "GET", "me"), flags);
      return;
    }
    if (sub === "logout") {
      emit({ ok: true, removed: deleteSavedToken() }, flags);
      return;
    }
    if (sub === "tokens") {
      const [action, tokId] = rest;
      const account = String(flags.account || "Event Lead");
      const password = flags["password-stdin"] ? readStdin() : (process.env.EVENT_CENTRE_PASSWORD || "");
      if (!password) fail(2, { error: "provide password via --password-stdin or EVENT_CENTRE_PASSWORD" });
      const humanTok = await humanLogin(flags, account, password);
      try {
        if (action === "list") {
          emit(await req(`${baseUrl(flags)}/api/v1/tokens`, { headers: { authorization: `Bearer ${humanTok}` } }), flags);
        } else if (action === "revoke" && tokId) {
          emit(await req(`${baseUrl(flags)}/api/v1/tokens/${encodeURIComponent(tokId)}`, { method: "DELETE", headers: { authorization: `Bearer ${humanTok}` } }), flags);
        } else {
          fail(2, { error: "usage: ec auth tokens list | revoke <id>" });
        }
      } finally {
        await humanLogout(flags, humanTok);
      }
      return;
    }
    fail(2, { error: `unknown auth subcommand: ${sub}` });
  }

  if (cmd === "events" && sub === "list") {
    const qs = new URLSearchParams();
    for (const k of ["from", "to", "q", "group", "teacher", "lead"]) if (flags[k]) qs.set(k, String(flags[k]));
    if (flags.deleted) qs.set("deleted", "1");
    emit(await api(flags, "GET", `events${qs.toString() ? "?" + qs : ""}`), flags);
    return;
  }

  if (cmd === "event") {
    const id = rest[0];
    if (sub === "get") {
      if (!id) fail(2, { error: "event id required" });
      const res = await api(flags, "GET", `events/${encodeURIComponent(id)}${flags.snapshots ? "?include=snapshots" : ""}`);
      if (flags.fields) {
        const want = new Set(listFlag(flags.fields));
        const ev = res.event || {}, slim = { id: ev.id, v: ev.v };
        if (want.has("meta")) for (const k of ["date", "name", "asmTime", "venue", "lead", "leading", "support", "remarks", "groups"]) slim[k] = ev[k];
        if (want.has("rundown")) slim.rows = (ev.rows || []).map(({ say, ...r }) => ({ ...r, script_blocks: (say || []).length }));
        if (want.has("tasks")) slim.tasks = ev.tasks || [];
        if (want.has("docs")) { slim.mcs = ev.mcs || []; slim.rows_say = (ev.rows || []).map((r) => ({ id: r.id, say: r.say || [] })); slim.awards = ev.awards || {}; slim.guests = ev.guests ?? null; slim.roll = ev.roll || {}; }
        if (want.has("att")) { slim.att = ev.att || {}; slim.leave = ev.leave || {}; }
        if (want.has("log")) slim.log = ev.log || [];
        emit({ ...res, event: slim }, flags);
        return;
      }
      emit(res, flags);
      return;
    }
    if (sub === "create") {
      if (!flags.name) fail(2, { error: "--name required" });
      let ops;
      if (flags["ops-file"]) ops = JSON.parse(fs.readFileSync(String(flags["ops-file"]), "utf8"));
      else if (flags.ops) ops = JSON.parse(String(flags.ops));
      const res = await api(flags, "POST", "events", {
        dryRun: !!flags["dry-run"],
        idempotencyKey: flags["dry-run"] ? undefined : (flags["idempotency-key"] || `ec-${crypto.randomUUID()}`),
        body: {
          id: flags.id || undefined,
          date: flags.date || "",
          name: flags.name,
          asmTime: flags.time || "",
          venue: flags.venue || "",
          lead: flags.lead || "",
          leading: listFlag(flags.leading) || [],
          support: listFlag(flags.support) || [],
          remarks: flags.remarks || "",
          preserve_teachers: !!flags["preserve-teachers"],
          summary: flags.summary || undefined,
          ops
        }
      });
      emit(res, flags);
      return;
    }
    if (sub === "meta") {
      if (!id) fail(2, { error: "event id required" });
      const fields = {};
      if (flags.date !== undefined) fields.date = String(flags.date);
      if (flags.name !== undefined) fields.name = String(flags.name);
      if (flags.time !== undefined) fields.asmTime = String(flags.time);
      if (flags.venue !== undefined) fields.venue = String(flags.venue);
      if (flags.lead !== undefined) fields.lead = String(flags.lead);
      if (flags.leading !== undefined) fields.leading = listFlag(flags.leading) || [];
      if (flags.support !== undefined) fields.support = listFlag(flags.support) || [];
      if (flags.remarks !== undefined) fields.remarks = String(flags.remarks);
      if (!Object.keys(fields).length) fail(2, { error: "provide at least one metadata flag" });
      emit(await patchWithAutoRev(flags, id, [{ op: "set_meta", fields }], flags.summary), flags);
      return;
    }
    if (sub === "patch") {
      if (!id) fail(2, { error: "event id required" });
      const rawOps = flags["ops-file"] ? fs.readFileSync(String(flags["ops-file"]), "utf8") : flags.ops;
      if (!rawOps) fail(2, { error: "--ops or --ops-file required" });
      const parsed = JSON.parse(String(rawOps));
      const ops = Array.isArray(parsed) ? parsed : parsed.ops;
      if (!Array.isArray(ops)) fail(2, { error: "ops must be a JSON array or { ops: [...] }" });
      emit(await patchWithAutoRev(flags, id, ops, flags.summary || parsed.summary), flags);
      return;
    }
    if (sub === "delete") {
      if (!id) fail(2, { error: "event id required" });
      emit(await api(flags, "POST", `events/${encodeURIComponent(id)}/delete`, { dryRun: !!flags["dry-run"] }), flags);
      return;
    }
    if (sub === "restore") {
      if (!id) fail(2, { error: "event id required" });
      emit(await api(flags, "POST", `events/${encodeURIComponent(id)}/restore`), flags);
      return;
    }
    if (sub === "history") {
      if (!id) fail(2, { error: "event id required" });
      emit(await api(flags, "GET", `events/${encodeURIComponent(id)}/history`), flags);
      return;
    }
    if (sub === "rollback") {
      if (!id || !flags.ts) fail(2, { error: "event id and --ts required" });
      emit(await api(flags, "POST", `events/${encodeURIComponent(id)}/restore-snapshot`, {
        dryRun: !!flags["dry-run"],
        body: { ts: Number(flags.ts), ...(flags.rev !== undefined ? { rev: Number(flags.rev) } : {}) }
      }), flags);
      return;
    }
    fail(2, { error: `unknown event subcommand: ${sub}` });
  }

  if (cmd === "group") {
    const [eventId, groupName] = rest;
    if (!eventId || !groupName) fail(2, { error: "usage: ec group add|remove <event-id> <group-name>" });
    if (sub === "add") {
      emit(await patchWithAutoRev(flags, eventId, [{
        op: "add_group", name: groupName,
        ...(flags.covers ? { covers: flags.covers } : {}),
        ...(flags.since ? { since: flags.since } : {}),
        ...(flags.acting ? { acting: flags.acting } : {})
      }], flags.summary || `Added ${groupName}`), flags);
      return;
    }
    if (sub === "remove") {
      emit(await patchWithAutoRev(flags, eventId, [{ op: "remove_group", name: groupName, remove_tasks: !!flags["remove-tasks"] }], flags.summary || `Removed ${groupName}`), flags);
      return;
    }
    fail(2, { error: `unknown group subcommand: ${sub}` });
  }

  if (cmd === "rundown") {
    const [eventId, rowId] = rest;
    if (!eventId) fail(2, { error: "event id required" });
    if (sub === "add") {
      const op = { op: "upsert_row", row: { ...(flags.id ? { id: flags.id } : {}), time: flags.time || "", title: flags.title || "", place: flags.place || "", remark: flags.remark || "" } };
      if (flags.index !== undefined) op.index = Number(flags.index);
      emit(await patchWithAutoRev(flags, eventId, [op], flags.summary || `Added rundown row ${flags.title || ""}`), flags);
      return;
    }
    if (sub === "update") {
      if (!rowId) fail(2, { error: "row id required" });
      const row = { id: rowId };
      for (const k of ["time", "title", "place", "remark"]) if (flags[k] !== undefined) row[k] = String(flags[k]);
      emit(await patchWithAutoRev(flags, eventId, [{ op: "upsert_row", row }], flags.summary || `Updated rundown row ${rowId}`), flags);
      return;
    }
    if (sub === "delete") {
      if (!rowId) fail(2, { error: "row id required" });
      emit(await patchWithAutoRev(flags, eventId, [{
        op: "delete_row", id: rowId,
        ...(flags["relink-to"] ? { relink_to: flags["relink-to"] } : {}),
        ...(flags.cascade ? { cascade: true } : {})
      }], flags.summary || `Deleted rundown row ${rowId}`), flags);
      return;
    }
    fail(2, { error: `unknown rundown subcommand: ${sub}` });
  }

  if (cmd === "task") {
    const [eventId, taskId] = rest;
    if (!eventId) fail(2, { error: "event id required" });
    if (sub === "add") {
      if (!flags.text || !flags.group) fail(2, { error: "--group and --text required" });
      const task = {
        ...(flags.id ? { id: flags.id } : {}),
        text: String(flags.text),
        to: listFlag(flags.group),
        ...(flags.row ? { row: String(flags.row) } : { date: String(flags.date || "") }),
        ...(flags.remark ? { remark: String(flags.remark) } : {}),
        ...(flags.role ? { role: true } : {})
      };
      emit(await patchWithAutoRev(flags, eventId, [{ op: "upsert_task", task }], flags.summary || `Added task ${flags.text}`), flags);
      return;
    }
    if (sub === "update") {
      if (!taskId) fail(2, { error: "task id required" });
      const task = { id: taskId };
      if (flags.text !== undefined) task.text = String(flags.text);
      if (flags.group !== undefined) task.to = listFlag(flags.group);
      if (flags.row !== undefined) task.row = String(flags.row);
      if (flags.date !== undefined) task.date = String(flags.date);
      if (flags.remark !== undefined) task.remark = String(flags.remark);
      if (flags.names !== undefined) task.names = listFlag(flags.names) || [];
      emit(await patchWithAutoRev(flags, eventId, [{ op: "upsert_task", task }], flags.summary || `Updated task ${taskId}`), flags);
      return;
    }
    if (sub === "delete") {
      if (!taskId) fail(2, { error: "task id required" });
      emit(await patchWithAutoRev(flags, eventId, [{ op: "delete_task", id: taskId }], flags.summary || `Deleted task ${taskId}`), flags);
      return;
    }
    fail(2, { error: `unknown task subcommand: ${sub}` });
  }

  if (cmd === "script" && sub === "set") {
    const eventId = rest[0];
    if (!eventId || !flags.file) fail(2, { error: "usage: ec script set <event-id> --file <json>" });
    const data = JSON.parse(fs.readFileSync(String(flags.file), "utf8"));
    emit(await patchWithAutoRev(flags, eventId, [{
      op: "set_script",
      mcs: data.mcs,
      blocks_by_row: data.blocks_by_row,
      clear_unspecified: !!flags["clear-unspecified"]
    }], flags.summary || "Updated script"), flags);
    return;
  }

  if (cmd === "awards" && sub === "set") {
    const eventId = rest[0];
    if (!eventId || !flags.file) fail(2, { error: "usage: ec awards set <event-id> --file <json|csv>" });
    const fpath = String(flags.file), text = fs.readFileSync(fpath, "utf8");
    let awards;
    if (fpath.toLowerCase().endsWith(".csv")) {
      const rows = parseCsv(text);
      if (rows.length && /award|獎項/i.test(rows[0][0] || "")) rows.shift();
      const map = new Map();
      for (const [award, cls, name] of rows) {
        if (!award) continue;
        if (!map.has(award)) map.set(award, []);
        if (cls || name) map.get(award).push([cls || "", name || ""]);
      }
      awards = [...map.entries()].map(([award, r]) => ({ award, rows: r }));
    } else {
      const data = JSON.parse(text);
      awards = Array.isArray(data) ? data : data.awards;
    }
    emit(await patchWithAutoRev(flags, eventId, [{ op: "set_awards", name: flags.name || "Participant List", awards }], flags.summary || "Updated participant list"), flags);
    return;
  }

  if (cmd === "guests" && sub === "set") {
    const eventId = rest[0];
    if (!eventId || !flags.file) fail(2, { error: "usage: ec guests set <event-id> --file <json|csv>" });
    const fpath = String(flags.file), text = fs.readFileSync(fpath, "utf8");
    let guests;
    if (fpath.toLowerCase().endsWith(".csv")) {
      const rows = parseCsv(text);
      if (rows.length && /name|姓名|嘉賓/i.test(rows[0][0] || "")) rows.shift();
      guests = rows.filter((r) => r[0]).map(([name, role]) => ({ name, role: role || "" }));
    } else {
      const data = JSON.parse(text);
      guests = Array.isArray(data) ? data : data.guests;
    }
    emit(await patchWithAutoRev(flags, eventId, [{ op: "set_guests", guests }], flags.summary || "Updated guest list"), flags);
    return;
  }

  if (cmd === "teachers" && sub === "check") {
    const qs = new URLSearchParams();
    if (rest.length) qs.set("codes", rest.join(","));
    if (flags["include-password"]) qs.set("include_password", "1");
    emit(await api(flags, "GET", `teachers${qs.toString() ? "?" + qs : ""}`), flags);
    return;
  }

  if (cmd === "org") {
    if (sub === "get") { emit(await api(flags, "GET", "org"), flags); return; }
    if (sub === "patch") {
      if (!flags.file) fail(2, { error: "--file <json> required" });
      emit(await api(flags, "PATCH", "org", { body: JSON.parse(fs.readFileSync(String(flags.file), "utf8")) }), flags);
      return;
    }
    if (sub === "sync-applications") { emit(await api(flags, "POST", "applications/sync"), flags); return; }
    fail(2, { error: `unknown org subcommand: ${sub}` });
  }

  if (cmd === "standin") {
    if (sub === "set") {
      if (!flags.group || !flags.person || !flags.event) fail(2, { error: "--group, --person, --event required" });
      emit(await api(flags, "POST", "standin", { body: { group: flags.group, person: flags.person, event: flags.event } }), flags);
      return;
    }
    if (sub === "clear") {
      if (!flags.group) fail(2, { error: "--group required" });
      emit(await api(flags, "DELETE", "standin", { body: { group: flags.group } }), flags);
      return;
    }
    fail(2, { error: `unknown standin subcommand: ${sub}` });
  }

  if (cmd === "feedback" && sub === "get") {
    if (!rest[0]) fail(2, { error: "event id required" });
    emit(await api(flags, "GET", `feedback?event=${encodeURIComponent(rest[0])}`), flags);
    return;
  }

  if (cmd === "backup") {
    const list = await api(flags, "GET", "events");
    const events = [];
    for (const e of list.events || []) events.push(await api(flags, "GET", `events/${encodeURIComponent(e.id)}`));
    const org = await api(flags, "GET", "org");
    const snap = { exported_at: new Date().toISOString(), base_url: baseUrl(flags), org, events };
    const outPath = flags.out ? String(flags.out) : path.join(BACKUP_DIR, `full-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(snap, null, 2) + "\n");
    emit({ ok: true, file: outPath, event_count: events.length }, flags);
    return;
  }

  if (cmd === "raw") {
    const method = (sub || "GET").toUpperCase();
    const v1Path = rest[0];
    if (!v1Path) fail(2, { error: "usage: ec raw <METHOD> <v1-path> [--data '<json>' | --file <json>]" });
    const body = flags.file ? JSON.parse(fs.readFileSync(String(flags.file), "utf8")) : flags.data ? JSON.parse(String(flags.data)) : undefined;
    emit(await api(flags, method, v1Path.replace(/^\/+/, ""), { body, dryRun: !!flags["dry-run"] }), flags);
    return;
  }

  fail(2, { error: `unknown command: ${pos.join(" ")}` });
}

main().catch((e) => fail(5, { error: "unexpected", detail: e && e.message ? e.message : String(e) }));
