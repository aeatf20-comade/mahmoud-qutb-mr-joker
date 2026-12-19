// ============================================================================
// Background job registry for long /api/joker-engineer requests.
// - POST returns { ok, jobId, status:"running" } immediately.
// - GET ?action=job_stream&jobId=... streams buffered + live SSE events:
//   step_start, equation_trace, file_written, test_result, done (+ error).
// - GET ?action=job&jobId=... returns a snapshot (events + result).
// In-memory only (single local dev-server process); jobs expire after TTL.
// ============================================================================
const jobs = new Map();
const JOB_TTL_MS = Number(process.env.JOKER_JOB_TTL_MS || 30 * 60 * 1000);
const MAX_JOBS = Number(process.env.JOKER_JOB_MAX || 200);
const HEARTBEAT_MS = Number(process.env.JOKER_JOB_HEARTBEAT_MS || 15000);
let seqCounter = 0;

function nowIso() {
  return new Date().toISOString();
}

function pruneJobs() {
  const cutoff = Date.now() - JOB_TTL_MS;
  for (const [id, job] of jobs) {
    if (job.terminal && job.updatedAtMs < cutoff) jobs.delete(id);
  }
  while (jobs.size > MAX_JOBS) {
    const oldest = jobs.keys().next().value;
    if (oldest === undefined) break;
    const oldJob = jobs.get(oldest);
    if (oldJob && !oldJob.terminal) break; // never drop a running job
    jobs.delete(oldest);
  }
}

export function createJob(kind, meta = {}) {
  pruneJobs();
  const id = `job_${Date.now().toString(36)}_${(++seqCounter).toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const job = {
    id,
    kind: String(kind || 'engineer'),
    meta: { ...meta },
    status: 'running',
    terminal: false,
    createdAt: nowIso(),
    updatedAt: nowIso(),
    createdAtMs: Date.now(),
    updatedAtMs: Date.now(),
    events: [],
    subscribers: new Set(),
    result: null,
    error: null,
  };
  jobs.set(id, job);
  return job;
}

export function getJob(jobOrId) {
  if (!jobOrId) return null;
  if (typeof jobOrId === 'object') return jobOrId;
  return jobs.get(String(jobOrId)) || null;
}

export function emitJobEvent(jobOrId, event = {}) {
  const job = getJob(jobOrId);
  if (!job || job.terminal) return null;
  const ev = {
    ...event,
    jobId: job.id,
    seq: job.events.length + 1,
    ts: nowIso(),
    at: nowIso(),
  };
  job.events.push(ev);
  job.updatedAt = ev.ts;
  job.updatedAtMs = Date.now();
  for (const sub of Array.from(job.subscribers)) {
    try { sub(ev); } catch (_) {}
  }
  return ev;
}

export function completeJob(jobOrId, resultPayload, httpStatus = 200) {
  const job = getJob(jobOrId);
  if (!job || job.terminal) return job;
  const payload = resultPayload && typeof resultPayload === 'object'
    ? resultPayload
    : { ok: false, success: false, error: String(resultPayload || 'فشل غير معروف') };
  const ok = payload.ok !== false && (!payload.qa || payload.qa.ok !== false);
  job.result = payload;
  job.status = ok ? 'done' : 'failed';
  job.error = ok ? null : (payload.error || payload.message || (payload.qa?.testReport?.logs || []).slice(-4).join(' | ') || 'فشل التنفيذ');
  emitJobEvent(job, { event: 'done', ok, status: httpStatus, result: payload });
  job.terminal = true;
  job.updatedAt = nowIso();
  job.updatedAtMs = Date.now();
  for (const sub of Array.from(job.subscribers)) {
    try { sub(null); } catch (_) {}
  }
  job.subscribers.clear();
  return job;
}

export function failJob(jobOrId, message, httpStatus = 500, extra = {}) {
  const job = getJob(jobOrId);
  if (!job || job.terminal) return job;
  const error = String(message || 'فشل غير معروف');
  emitJobEvent(job, { event: 'error', ok: false, status: httpStatus, error, ...extra });
  return completeJob(job, { ok: false, success: false, error, ...extra }, httpStatus);
}

export function getJobSnapshot(jobOrId) {
  const job = getJob(jobOrId);
  if (!job) return null;
  return {
    ok: true,
    success: true,
    jobId: job.id,
    kind: job.kind,
    status: job.status,
    terminal: job.terminal,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    meta: job.meta,
    eventsCount: job.events.length,
    events: job.events,
    result: job.result,
    error: job.error,
  };
}

export function streamJobToResponse(jobOrId, req, res) {
  const job = getJob(jobOrId);
  if (!job) {
    res.status(404).json({ ok: false, success: false, error: 'المهمة غير موجودة أو انتهت صلاحيتها' });
    return false;
  }
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  if (typeof res.flushHeaders === 'function') {
    try { res.flushHeaders(); } catch (_) {}
  }

  let closed = false;
  let heartbeat = null;
  let onEvent = null;

  const cleanup = () => {
    if (closed) return;
    closed = true;
    if (onEvent) job.subscribers.delete(onEvent);
    if (heartbeat) clearInterval(heartbeat);
    heartbeat = null;
  };

  const writeEvent = (ev) => {
    if (closed) return;
    try {
      res.write(`id: ${ev.seq}\ndata: ${JSON.stringify(ev)}\n\n`);
    } catch (_) {
      cleanup();
    }
  };

  const closeStream = () => {
    if (closed) return;
    try { res.end(); } catch (_) {}
    cleanup();
  };

  onEvent = (ev) => {
    if (closed) return;
    if (ev == null) {
      closeStream();
      return;
    }
    writeEvent(ev);
    if (ev.event === 'done') {
      closeStream();
    }
  };

  // Replay everything already buffered (e.g. SSE client connected after POST).
  for (const ev of job.events) {
    onEvent(ev);
    if (closed) return true;
  }
  if (job.terminal) {
    closeStream();
    return true;
  }

  job.subscribers.add(onEvent);
  heartbeat = setInterval(() => {
    if (closed) return;
    try { res.write(`: ping ${Date.now()}\n\n`); } catch (_) { cleanup(); }
  }, HEARTBEAT_MS);
  if (typeof heartbeat.unref === 'function') heartbeat.unref();
  if (typeof req?.on === 'function') req.on('close', cleanup);
  if (typeof res.on === 'function') res.on('close', cleanup);
  return true;
}
