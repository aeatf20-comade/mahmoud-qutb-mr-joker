// Regression: real dev-server.mjs child process must honor ENGINEER_MODEL from its env file.
// (1) Spawns the real dev-server with JOKER_ENV_FILE -> temp env file containing a FAKE
//     ENGINEER_MODEL and GEMINI_API_BASE_URL pointing at a local fake upstream that records
//     every model request. Asserts the startup line lists the models in order and that the
//     FIRST upstream request targets the fake model name (no real key, no live build).
// (2) Spawns the real dev-server normally (no JOKER_ENV_FILE) with an inherited OS-level
//     ENGINEER_MODEL (read from the Windows registry, e.g. set once with `setx`) and asserts
//     the project .env.local value wins and is printed first at startup.
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import net from "node:net";
import { spawn, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FAKE_MODEL = `gemini-fake-first-${Math.random().toString(36).slice(2, 8)}`;
const FALLBACKS = ["gemini-3.6-flash", "gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
const EXPECTED_ORDER = [FAKE_MODEL, ...FALLBACKS];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

function modelFromUrl(url) {
  const m = String(url).match(/\/models\/([^:/]+):generateContent/);
  return m ? m[1] : "";
}

function startFakeGemini() {
  const hits = [];
  const server = http.createServer((req, res) => {
    hits.push(modelFromUrl(req.url));
    res.writeHead(503, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: { code: 503, message: "The model is overloaded. high demand", status: "UNAVAILABLE" } }));
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({ server, hits, port: server.address().port })));
}

function readEnvFileValue(file, wantedKey) {
  if (!fs.existsSync(file)) return "";
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq === -1) continue;
    if (t.slice(0, eq).trim() !== wantedKey) continue;
    return t.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
  }
  return "";
}

function readOsPersistedEngineerModel() {
  if (process.platform !== "win32") return "";
  try {
    const out = execFileSync("reg", ["query", "HKCU\\Environment"], { encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
    const m = out.match(/^\s+ENGINEER_MODEL\s+REG_(?:EXPAND_)?SZ\s+(.+?)\s*$/im);
    return m ? m[1].trim() : "";
  } catch (_) {
    return "";
  }
}

async function startDevServer(childEnv) {
  const port = await freePort();
  const proc = spawn(process.execPath, ["dev-server.mjs"], {
    cwd: ROOT,
    env: { ...childEnv, PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stdout = "";
  let stderr = "";
  proc.stdout.on("data", (d) => { stdout += d.toString(); });
  proc.stderr.on("data", (d) => { stderr += d.toString(); });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${base}/api/joker-engineer?action=ping`);
      if (r.ok) {
        for (let j = 0; j < 20 && !stdout.includes("Engineer models:"); j++) await sleep(150);
        return { proc, base, stdout: () => stdout, stderr: () => stderr };
      }
    } catch (_) {}
    await sleep(300);
  }
  proc.kill();
  throw new Error("dev-server did not become ready.\nSTDOUT:\n" + stdout.slice(-1200) + "\nSTDERR:\n" + stderr.slice(-1200));
}

async function stopDevServer(srv) {
  if (!srv?.proc) return;
  srv.proc.kill();
  for (let i = 0; i < 20; i++) {
    if (srv.proc.exitCode !== null) break;
    await sleep(100);
  }
}

function startupModelLine(stdout) {
  const line = stdout.split(/\r?\n/).find((l) => l.includes("Engineer models:"));
  if (!line) return null;
  const names = line.split("Engineer models:")[1].split(">").map((s) => s.trim()).filter(Boolean);
  return { line: line.trim(), names };
}

let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    console.log(`PASS | ${name}`);
    passed++;
  } catch (e) {
    console.log(`FAIL | ${name}\n      ${e?.message || e}`);
    failed++;
  }
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "joker-envtest-"));
const fake = await startFakeGemini();
const servers = [];
try {
  const envFilePath = path.join(tmpDir, "engineer-test.env");
  fs.writeFileSync(envFilePath, [
    `ENGINEER_MODEL=${FAKE_MODEL}`,
    "GEMINI_API_KEY=test-dummy-key-not-real",
    `GEMINI_API_BASE_URL=http://127.0.0.1:${fake.port}`,
    "OLLAMA_URL=http://127.0.0.1:9",
    "SUPABASE_URL=http://127.0.0.1:9",
    "SUPABASE_ANON_KEY=test-dummy",
    "",
  ].join("\n"));

  const childEnv = { ...process.env, JOKER_ENV_FILE: envFilePath, JOKER_DISABLE_BACKGROUND: "1" };
  for (const k of [
    "GEMINI_API_KEY", "GOOGLE_API_KEY", "GEMINI_API_KEY_2", "GEMINI_API_KEY_3", "GOOGLE_GENERATIVE_AI_API_KEY",
    "JOKER_ADMIN_TOKEN", "JOKER_ADMIN_SECRET", "JOKER_ENGINEER_MODEL", "ENGINEER_MODEL_TIMEOUT_MS",
    "GEMINI_API_BASE_URL", "OLLAMA_URL", "SUPABASE_URL", "SUPABASE_ANON_KEY",
  ]) delete childEnv[k];

  const projectsDir = path.join(ROOT, "projects");
  const projectsBefore = fs.existsSync(projectsDir) ? fs.readdirSync(projectsDir).sort() : [];

  await test("(1) real dev-server + temp env file: startup prints ordered models, first upstream request targets fake ENGINEER_MODEL", async () => {
    const srv = await startDevServer(childEnv);
    servers.push(srv);
    const printed = startupModelLine(srv.stdout());
    assert.ok(printed, "startup line 'Engineer models:' not found");
    assert.deepEqual(printed.names, EXPECTED_ORDER, `startup order mismatch: ${printed.line}`);

    const res = await fetch(`${srv.base}/api/joker-engineer`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "build_project", prompt: "ابنِ مشروع اختبار بسيط", sync: true }),
    });
    const body = await res.json();
    console.log("      startup line:", printed.line);
    console.log("      upstream hit order:", JSON.stringify(fake.hits));
    console.log("      sync status:", res.status, "error:", String(body?.error || "").slice(0, 160));
    assert.ok(res.status >= 400 && body?.ok === false, "expected failed build once every model is unavailable");
    assert.deepEqual(fake.hits, EXPECTED_ORDER, `upstream model order mismatch: ${JSON.stringify(fake.hits)}`);
    assert.equal(fake.hits[0], FAKE_MODEL, "FIRST upstream request must target the env-file ENGINEER_MODEL");

    const projectsAfter = fs.existsSync(projectsDir) ? fs.readdirSync(projectsDir).sort() : [];
    assert.deepEqual(projectsAfter, projectsBefore, "failed plan must not create any project directory");
  });

  await test("(2) real dev-server + .env.local: persisted OS ENGINEER_MODEL does not shadow the project env file", async () => {
    const localValue = readEnvFileValue(path.join(ROOT, ".env.local"), "ENGINEER_MODEL");
    const osValue = readOsPersistedEngineerModel();
    if (!localValue || !osValue || localValue === osValue) {
      console.log(`      SKIP: no persisted OS ENGINEER_MODEL shadowing .env.local (os=${osValue || "unset"}, envLocal=${localValue || "unset"})`);
      return;
    }
    const env = { ...process.env, ENGINEER_MODEL: osValue, JOKER_DISABLE_BACKGROUND: "1" };
    delete env.JOKER_ENV_FILE;
    const srv = await startDevServer(env);
    servers.push(srv);
    const printed = startupModelLine(srv.stdout());
    assert.ok(printed, "startup line 'Engineer models:' not found");
    console.log("      startup line:", printed.line);
    assert.equal(printed.names[0], localValue, `inherited OS value (${osValue}) must not beat .env.local (${localValue})`);
  });
} finally {
  for (const srv of servers) await stopDevServer(srv);
  await new Promise((r) => fake.server.close(r));
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
