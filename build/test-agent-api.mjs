// Zero-dependency end-to-end smoke test for /api/v1/* and cli/ec.mjs (Node 24 node:sqlite D1 adapter).
// Run: node build/test-agent-api.mjs
// No production accounts, data or real names are used.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
const execFileAsync = promisify(execFile);
import { DatabaseSync } from "node:sqlite";
import { handleEvents } from "../src/events-api.js";
import { handleAgentApi } from "../src/agent-api.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const cliPath = path.join(root, "cli", "ec.mjs");
const fixturePw = "fixture-only-sign-in";
const fontKey = Buffer.alloc(32, 9).toString("base64");

function makeD1() {
  const sqlite = new DatabaseSync(":memory:");
  const wrap = (sql, params = []) => ({
    bind: (...p) => wrap(sql, p),
    async all() { return { results: sqlite.prepare(sql).all(...params) }; },
    async first() { return sqlite.prepare(sql).get(...params) ?? null; },
    async run() {
      const r = sqlite.prepare(sql).run(...params);
      return { success: true, meta: { changes: r.changes } };
    }
  });
  return {
    prepare: (sql) => wrap(sql),
    async batch(stmts) {
      const out = [];
      for (const s of stmts) out.push(await s.run());
      return out;
    },
    close: () => sqlite.close()
  };
}

async function startServer() {
  const db = makeD1();
  const env = { DB: db, FONT_KEY: fontKey };
  const dispatch = async (request) => {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return new Response("ok");
    const p = url.pathname.slice(5);
    if (p.startsWith("v1/")) return handleAgentApi(request, env, url, p.slice(3));
    return handleEvents(request, env, url, p);
  };

  await dispatch(new Request("http://fixture/api/state"));
  const salt = "22".repeat(16);
  const digest = crypto.pbkdf2Sync(fixturePw, Buffer.from(salt, "hex"), 100000, 32, "sha256").toString("hex");
  await db.prepare("INSERT INTO accounts (id, hash, changed) VALUES (?, ?, ?)").bind("Event Lead", salt + ":" + digest, 1).run();
  for (const [k, v] of [["chairs", ["Fixture Chair"]], ["admins", ["AAA"]], ["rosters", { "MC Group A": { lead: { name: "Fixture Lead" }, people: [{ name: "Fixture Member" }] } }]]) {
    await db.prepare("INSERT INTO settings (k, v) VALUES (?, ?)").bind(k, JSON.stringify(v)).run();
  }

  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const headers = {};
    for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers[k] = Array.isArray(v) ? v.join(", ") : v;
    const r = await dispatch(new Request(`http://127.0.0.1${req.url}`, { method: req.method, headers, body }));
    res.writeHead(r.status, Object.fromEntries(r.headers.entries()));
    res.end(Buffer.from(await r.arrayBuffer()));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  return { db, server, url, close: async () => { server.closeAllConnections(); server.close(); db.close(); } };
}

async function runCli(args, { url, token, expectFail } = {}) {
  const env = { ...process.env, EVENT_CENTRE_URL: url, EVENT_CENTRE_TOKEN: token || "" };
  try {
    const { stdout } = await execFileAsync(process.execPath, [cliPath, ...args, "--json"], { env, encoding: "utf8" });
    if (expectFail) assert.fail(`Expected failure for ${args.join(" ")}, got stdout: ${stdout}`);
    return { code: 0, data: JSON.parse(stdout) };
  } catch (e) {
    if (!expectFail) throw new Error(`CLI failed (${e.code}): ${args.join(" ")}\nstderr: ${e.stderr}\nstdout: ${e.stdout}`);
    return { code: e.code, data: JSON.parse((e.stderr || "").trim()) };
  }
}

async function main() {
  const s = await startServer();
  try {
    // 1. Human login -> mint scoped Agent token
    const loginRes = await fetch(`${s.url}/api/login`, { method: "POST", headers: { "content-type": "application/json", "x-page": "4" }, body: JSON.stringify({ account: "Event Lead", password: fixturePw }) });
    const { token: humanToken } = await loginRes.json();
    const mintRes = await fetch(`${s.url}/api/v1/tokens`, {
      method: "POST",
      headers: { authorization: `Bearer ${humanToken}`, "content-type": "application/json" },
      body: JSON.stringify({ name: "smoke-agent", actor: "Fixture Chair (Agent)", scopes: ["read", "events:write", "org:write"] })
    });
    assert.equal(mintRes.status, 201);
    const minted = await mintRes.json();
    const tok = minted.token;
    assert.ok(tok.startsWith("ec_live_"));

    // 2. auth status & org get
    const me = (await runCli(["auth", "status"], { url: s.url, token: tok })).data;
    assert.equal(me.actor, "Fixture Chair (Agent)");
    const org = (await runCli(["org", "get"], { url: s.url, token: tok })).data;
    assert.deepEqual(org.admins, ["AAA"]);

    // 3. Dry-run + real create (oneLeading + auto teacher account + password hidden without teachers:credentials)
    const dryCreate = (await runCli(["event", "create", "--id", "e261209", "--date", "26/12/09", "--name", "Fixture Assembly", "--time", "07:45", "--venue", "Hall", "--leading", "BBB,AAA", "--dry-run"], { url: s.url, token: tok })).data;
    assert.equal(dryCreate.dry_run, true);
    assert.deepEqual(dryCreate.teacher_accounts_preview.would_create, ["BBB"]);

    const created = (await runCli(["event", "create", "--id", "e261209", "--date", "26/12/09", "--name", "Fixture Assembly", "--time", "07:45", "--venue", "Hall", "--leading", "BBB,AAA"], { url: s.url, token: tok })).data;
    assert.equal(created.id, "e261209");
    assert.deepEqual(created.event.leading, ["AAA"]);
    assert.deepEqual(created.event.support, ["BBB"]);
    assert.equal(created.made[0].id, "BBB");
    assert.equal(created.made[0].password, undefined, "password hidden without teachers:credentials scope");

    // 4. List + teachers check
    assert.equal((await runCli(["events", "list", "--q", "Assembly"], { url: s.url, token: tok })).data.count, 1);
    const teachers = (await runCli(["teachers", "check", "AAA", "BBB"], { url: s.url, token: tok })).data.teachers;
    assert.equal(teachers.find((t) => t.code === "AAA").is_ca_editor, true);
    assert.equal(teachers.find((t) => t.code === "AAA").needs_template_b, false);
    assert.equal(teachers.find((t) => t.code === "BBB").needs_template_b, true);

    // 5. Group + rundown + task + guardrails (assignee protection & linked-row protection)
    await runCli(["group", "add", "e261209", "MC Group A"], { url: s.url, token: tok });
    await runCli(["rundown", "add", "e261209", "--id", "r1", "--time", "08:00", "--title", "Opening", "--place", "Hall"], { url: s.url, token: tok });
    await runCli(["task", "add", "e261209", "--id", "t1", "--group", "MC Group A", "--row", "r1", "--text", "Host 1"], { url: s.url, token: tok });
    await runCli(["task", "update", "e261209", "t1", "--names", "Fixture Member", "--allow-overwrite-assignees"], { url: s.url, token: tok });

    const blockedTask = await runCli(["task", "delete", "e261209", "t1"], { url: s.url, token: tok, expectFail: true });
    assert.equal(blockedTask.code, 2);
    assert.equal(blockedTask.data.error, "guardrail_violation");

    const blockedRow = await runCli(["rundown", "delete", "e261209", "r1"], { url: s.url, token: tok, expectFail: true });
    assert.equal(blockedRow.code, 2);
    assert.equal(blockedRow.data.error, "guardrail_violation");

    // 6. History snapshot & rollback
    const metaUpd = (await runCli(["event", "meta", "e261209", "--venue", "Main Hall", "--summary", "Venue update"], { url: s.url, token: tok })).data;
    assert.equal(metaUpd.event.venue, "Main Hall");
    const hist = (await runCli(["event", "history", "e261209"], { url: s.url, token: tok })).data.history;
    const snapEntry = hist.find((h) => h.what === "Venue update" && h.has_snap);
    assert.ok(snapEntry, "server stored pre-change snapshot");
    const rolled = (await runCli(["event", "rollback", "e261209", "--ts", String(snapEntry.ts)], { url: s.url, token: tok })).data;
    assert.equal(rolled.event.venue, "Hall");

    // 7. Delete & restore
    await runCli(["event", "delete", "e261209"], { url: s.url, token: tok });
    assert.equal((await runCli(["events", "list"], { url: s.url, token: tok })).data.count, 0);
    await runCli(["event", "restore", "e261209"], { url: s.url, token: tok });
    assert.equal((await runCli(["events", "list"], { url: s.url, token: tok })).data.count, 1);

    // 8. Token revoke -> immediate 401 (exit 3)
    const revRes = await fetch(`${s.url}/api/v1/tokens/${minted.id}`, { method: "DELETE", headers: { authorization: `Bearer ${humanToken}` } });
    assert.equal(revRes.status, 200);
    const denied = await runCli(["auth", "status"], { url: s.url, token: tok, expectFail: true });
    assert.equal(denied.code, 3);

    console.log("PASS agent API + ec CLI end-to-end smoke test");
  } finally {
    await s.close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
