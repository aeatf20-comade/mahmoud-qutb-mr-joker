// ============================================================================
// ☁️ Cloud Persistence Sync for Hugging Face Docker Space: api/_cloud-sync.js
// Ensures generated & edited projects in `projects/<slug>/` + registry metadata
// are synced to Supabase (`managed_projects` + Storage bucket `joker-projects`)
// and optionally to GitHub REST Trees API (`GITHUB_TOKEN` + `GITHUB_SYNC_REPO`),
// and automatically restored on Hugging Face Space startup / restart.
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { ROOT_DIR } from "./_shared.js";

const BUCKET_NAME = "joker-projects";
const MAX_SYNC_FILE_BYTES = 1.5 * 1024 * 1024;
let bucketEnsured = false;

function getSupabaseCreds() {
  const url = String(process.env.SUPABASE_URL || "").trim().replace(/\/$/, "");
  const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  const anonKey = String(process.env.SUPABASE_ANON_KEY || "").trim();
  const adminTok = String(process.env.JOKER_ADMIN_TOKEN || process.env.JOKER_ADMIN_SECRET || "").trim();
  const key = serviceKey || anonKey;
  return { url, key, isService: Boolean(serviceKey), adminTok };
}

function sbHeaders({ key, adminTok }, extra = {}) {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    ...(adminTok ? { "x-joker-token": adminTok, "x-joker-secret": adminTok } : {}),
    ...extra,
  };
}

function collectProjectFiles(projectDir) {
  const files = {};
  if (!fs.existsSync(projectDir)) return files;
  const walk = (dir, prefix = "") => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.name === "node_modules" || ent.name === ".git" || ent.name.startsWith(".engineer-")) continue;
      const abs = path.join(dir, ent.name);
      const rel = prefix ? `${prefix}/${ent.name}` : ent.name;
      if (ent.isDirectory()) {
        walk(abs, rel);
      } else if (ent.isFile()) {
        const st = fs.statSync(abs);
        if (st.size <= MAX_SYNC_FILE_BYTES) {
          files[rel] = fs.readFileSync(abs).toString("base64");
        }
      }
    }
  };
  walk(projectDir);
  return files;
}

async function ensureSupabaseBucket(creds) {
  if (bucketEnsured || !creds.url || !creds.isService) return;
  try {
    await fetch(`${creds.url}/storage/v1/bucket`, {
      method: "POST",
      headers: sbHeaders(creds, { "Content-Type": "application/json" }),
      body: JSON.stringify({ id: BUCKET_NAME, name: BUCKET_NAME, public: false }),
      signal: AbortSignal.timeout(8000),
    });
    bucketEnsured = true;
  } catch (_) {}
}

async function syncToGithubTree(slug, filesB64) {
  const token = String(process.env.GITHUB_TOKEN || "").trim();
  const repo = String(process.env.GITHUB_SYNC_REPO || "").trim();
  const branch = String(process.env.GITHUB_SYNC_BRANCH || "main").trim();
  if (!token || !repo || !repo.includes("/")) return false;

  const ghHeaders = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "Content-Type": "application/json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  const apiBase = `https://api.github.com/repos/${repo}`;

  const refRes = await fetch(`${apiBase}/git/ref/heads/${encodeURIComponent(branch)}`, {
    headers: ghHeaders,
    signal: AbortSignal.timeout(10000),
  });
  if (!refRes.ok) return false;
  const refData = await refRes.json();
  const parentSha = refData?.object?.sha;
  if (!parentSha) return false;

  const commitRes = await fetch(`${apiBase}/git/commits/${parentSha}`, {
    headers: ghHeaders,
    signal: AbortSignal.timeout(10000),
  });
  if (!commitRes.ok) return false;
  const baseTreeSha = (await commitRes.json())?.tree?.sha;
  if (!baseTreeSha) return false;

  const treeItems = [];
  for (const [rel, b64] of Object.entries(filesB64)) {
    const blobRes = await fetch(`${apiBase}/git/blobs`, {
      method: "POST",
      headers: ghHeaders,
      body: JSON.stringify({ content: b64, encoding: "base64" }),
      signal: AbortSignal.timeout(12000),
    });
    if (!blobRes.ok) continue;
    const blobSha = (await blobRes.json())?.sha;
    if (blobSha) {
      treeItems.push({ path: `projects/${slug}/${rel}`, mode: "100644", type: "blob", sha: blobSha });
    }
  }
  for (const metaName of ["projects-registry.json", "project-context.json"]) {
    const metaAbs = path.join(ROOT_DIR, metaName);
    if (fs.existsSync(metaAbs)) {
      const blobRes = await fetch(`${apiBase}/git/blobs`, {
        method: "POST",
        headers: ghHeaders,
        body: JSON.stringify({ content: fs.readFileSync(metaAbs, "utf8"), encoding: "utf-8" }),
        signal: AbortSignal.timeout(10000),
      });
      if (blobRes.ok) {
        const blobSha = (await blobRes.json())?.sha;
        if (blobSha) treeItems.push({ path: metaName, mode: "100644", type: "blob", sha: blobSha });
      }
    }
  }
  if (!treeItems.length) return false;

  const newTreeRes = await fetch(`${apiBase}/git/trees`, {
    method: "POST",
    headers: ghHeaders,
    body: JSON.stringify({ base_tree: baseTreeSha, tree: treeItems }),
    signal: AbortSignal.timeout(12000),
  });
  if (!newTreeRes.ok) return false;
  const newTreeSha = (await newTreeRes.json())?.sha;

  const newCommitRes = await fetch(`${apiBase}/git/commits`, {
    method: "POST",
    headers: ghHeaders,
    body: JSON.stringify({
      message: `chore(joker-sync): auto-sync project ${slug}`,
      tree: newTreeSha,
      parents: [parentSha],
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!newCommitRes.ok) return false;
  const newCommitSha = (await newCommitRes.json())?.sha;

  const patchRes = await fetch(`${apiBase}/git/refs/heads/${encodeURIComponent(branch)}`, {
    method: "PATCH",
    headers: ghHeaders,
    body: JSON.stringify({ sha: newCommitSha, force: false }),
    signal: AbortSignal.timeout(10000),
  });
  return patchRes.ok;
}

export async function syncProjectToCloud(slug, meta = {}) {
  const cleanSlug = String(slug || "").trim();
  if (!cleanSlug || cleanSlug === "main-website" || !/^[a-z0-9][a-z0-9-_]*$/i.test(cleanSlug)) {
    return { ok: false, skipped: true };
  }
  const projectDir = path.join(ROOT_DIR, "projects", cleanSlug);
  if (!fs.existsSync(projectDir)) return { ok: false, skipped: true };

  const filesB64 = collectProjectFiles(projectDir);
  const creds = getSupabaseCreds();
  const results = { supabaseMeta: false, supabaseStorage: false, github: false };

  if (creds.url && creds.key) {
    // 1. Upsert project registry metadata into public.managed_projects
    try {
      const r = await fetch(`${creds.url}/rest/v1/managed_projects?on_conflict=slug`, {
        method: "POST",
        headers: sbHeaders(creds, {
          "Content-Type": "application/json",
          Prefer: "resolution=merge-duplicates,return=minimal",
        }),
        body: JSON.stringify({
          slug: cleanSlug,
          name: String(meta.name || cleanSlug),
          local_path: `projects/${cleanSlug}`,
          is_active: true,
          updated_at: new Date().toISOString(),
        }),
        signal: AbortSignal.timeout(8000),
      });
      results.supabaseMeta = r.ok;
    } catch (_) {}

    // 2. Upload full snapshot JSON to Supabase Storage bucket `joker-projects`
    if (creds.isService && Object.keys(filesB64).length > 0) {
      try {
        await ensureSupabaseBucket(creds);
        const snapshotPayload = JSON.stringify({
          slug: cleanSlug,
          name: String(meta.name || cleanSlug),
          updatedAt: new Date().toISOString(),
          filesB64,
        });
        const upRes = await fetch(
          `${creds.url}/storage/v1/object/${BUCKET_NAME}/${encodeURIComponent(cleanSlug)}/snapshot.json`,
          {
            method: "POST",
            headers: sbHeaders(creds, {
              "Content-Type": "application/json",
              "x-upsert": "true",
            }),
            body: snapshotPayload,
            signal: AbortSignal.timeout(15000),
          }
        );
        results.supabaseStorage = upRes.ok;
      } catch (_) {}
    }
  }

  // 3. Optional direct GitHub Tree sync
  try {
    results.github = await syncToGithubTree(cleanSlug, filesB64);
  } catch (_) {}

  return { ok: true, slug: cleanSlug, ...results };
}

export async function restoreProjectsFromCloud() {
  const creds = getSupabaseCreds();
  if (!creds.url || !creds.key) return { restored: 0 };

  let restored = 0;
  try {
    const listRes = await fetch(
      `${creds.url}/rest/v1/managed_projects?is_active=eq.true&select=slug,name`,
      {
        headers: sbHeaders(creds),
        signal: AbortSignal.timeout(10000),
      }
    );
    if (!listRes.ok) return { restored: 0 };
    const rows = await listRes.json();
    if (!Array.isArray(rows) || !rows.length) return { restored: 0 };

    for (const row of rows) {
      const slug = String(row?.slug || "").trim();
      if (!slug || !/^[a-z0-9][a-z0-9-_]*$/i.test(slug)) continue;
      const targetDir = path.join(ROOT_DIR, "projects", slug);
      if (fs.existsSync(path.join(targetDir, "index.html"))) continue;
      if (!creds.isService) continue;

      try {
        const snapRes = await fetch(
          `${creds.url}/storage/v1/object/${BUCKET_NAME}/${encodeURIComponent(slug)}/snapshot.json`,
          {
            headers: sbHeaders(creds),
            signal: AbortSignal.timeout(15000),
          }
        );
        if (!snapRes.ok) continue;
        const snap = await snapRes.json();
        const filesB64 = snap?.filesB64 || {};
        for (const [rel, b64] of Object.entries(filesB64)) {
          const safeRel = String(rel).replace(/\\/g, "/").replace(/^\/+/, "");
          if (!safeRel || safeRel.includes("..")) continue;
          const outAbs = path.resolve(targetDir, safeRel);
          if (!outAbs.startsWith(path.resolve(targetDir) + path.sep)) continue;
          fs.mkdirSync(path.dirname(outAbs), { recursive: true });
          fs.writeFileSync(outAbs, Buffer.from(String(b64), "base64"));
        }
        restored++;
      } catch (_) {}
    }
  } catch (_) {}

  if (restored > 0) {
    console.log(`☁️ [Cloud Persistence] Restored ${restored} project(s) from Supabase Storage.`);
  }
  return { restored };
}
