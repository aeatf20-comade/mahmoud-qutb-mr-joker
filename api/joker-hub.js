// api/joker-hub.js — Unified Cross-Page State & Live SSE Hub for Mr. Joker Ecosystem
import fs from 'node:fs';
import path from 'node:path';

const STATE_FILE = path.join(process.cwd(), '.joker', 'hub-state.json');
const clients = globalThis.__jokerHubClients || (globalThis.__jokerHubClients = new Set());

const SUPPORTED_EVENTS = new Set([
  'navigate',
  'set_project',
  'add_lead',
  'sync_crm',
  'meeting_signal',
  'sync',
]);

function defaultState() {
  return {
    activeProject: null,
    activePage: '/command-center',
    leads: [],
    meeting: null,
    lastCrmSync: null,
    events: [],
    updatedAt: new Date().toISOString(),
  };
}

function readState() {
  try {
    const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    return { ...defaultState(), ...parsed };
  } catch {
    return defaultState();
  }
}

function writeState(state) {
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  state.updatedAt = new Date().toISOString();
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
}

function broadcast(event) {
  const payload = `data: ${JSON.stringify(event)}\n\n`;
  for (const res of clients) {
    try {
      res.write(payload);
    } catch {
      clients.delete(res);
    }
  }
}

function parseBody(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(String(raw));
  } catch {
    return {};
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  const host = (req.headers && req.headers.host) || 'localhost';
  const url = new URL(req.url || '/api/joker-hub', `http://${host}`);
  const action = (req.query && req.query.action) || url.searchParams.get('action') || 'state';

  // 1) بث حي بين كل الصفحات (Server-Sent Events)
  if (req.method === 'GET' && action === 'stream') {
    try { req.socket?.setTimeout?.(0); } catch {}
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write(`data: ${JSON.stringify({ type: 'init', state: readState() })}\n\n`);
    clients.add(res);

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
        clients.delete(res);
      }
    }, 25000);
    if (typeof heartbeat.unref === 'function') heartbeat.unref();

    req.on('close', () => {
      clearInterval(heartbeat);
      clients.delete(res);
    });
    return;
  }

  // 2) قراءة الحالة المشتركة
  if (req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ ok: true, state: readState() }));
  }

  // 3) تنفيذ ربط/حدث بين الصفحات
  if (req.method === 'POST') {
    const body = parseBody(req.body);
    const state = readState();
    const rawType = String(body.type || 'sync').trim();
    const type = SUPPORTED_EVENTS.has(rawType) ? rawType : rawType || 'sync';
    const payload = body.payload && typeof body.payload === 'object' ? body.payload : {};

    const event = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      type,
      source: String(body.source || 'unknown'),
      target: String(body.target || 'all'),
      payload,
      at: new Date().toISOString(),
    };

    if (type === 'set_project' && payload.slug) {
      state.activeProject = String(payload.slug);
    }

    if (type === 'navigate' && payload.route) {
      state.activePage = String(payload.route);
    }

    if (type === 'add_lead') {
      const leadName = String(payload.name || payload.full_name || '').trim();
      if (leadName) {
        const normalizedLead = {
          id: payload.id || event.id,
          name: leadName,
          full_name: leadName,
          phone: payload.phone || payload.whatsapp_number || '',
          whatsapp_number: payload.whatsapp_number || payload.phone || '',
          service_type: payload.service_type || payload.service || 'تطوير موقع / نظام ذكي',
          project_description: payload.project_description || payload.details || payload.notes || 'طلب تنفيذ مشروع جديد',
          status: payload.status || 'new',
          deal_value: Number(payload.deal_value || 0),
          assigned_to: payload.assigned_to || null,
          notes: payload.notes || '',
          source: payload.source || event.source,
          createdAt: event.at,
          created_at: payload.created_at || event.at,
        };
        state.leads = [
          normalizedLead,
          ...state.leads.filter((l) => l.id !== normalizedLead.id),
        ].slice(0, 200);
        event.payload = normalizedLead;
      }
    }

    if (type === 'sync_crm') {
      state.lastCrmSync = event.at;
      if (Array.isArray(payload.leads)) {
        state.leads = payload.leads.slice(0, 200);
      }
    }

    if (type === 'meeting_signal') {
      state.meeting = {
        ...(state.meeting || {}),
        ...payload,
        updatedAt: event.at,
      };
      if (payload.slug) {
        state.activeProject = String(payload.slug);
      }
    }

    state.events.unshift(event);
    state.events = state.events.slice(0, 50);
    writeState(state);
    broadcast(event);

    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ ok: true, event, state }));
  }

  res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
}
