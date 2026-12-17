import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STORE_PATH = path.join(__dirname, '..', 'data', 'crm-store.json');

const SEED_STORE = {
  integration: {
    websiteConnected: true,
    webhookActive: true,
    lastSync: '2026-12-16T14:00:00.000Z',
  },
  deals: [
    { id: 101, clientName: 'أحمد المنشاوي', company: 'شركة النور للتجارة', amount: 45000, stage: 'مكتملة', followUpDate: '2026-12-20' },
    { id: 102, clientName: 'سارة عبد الرحمن', company: 'مؤسسة الفجر الرقمي', amount: 32000, stage: 'قيد التفاوض', followUpDate: '2026-12-24' },
    { id: 103, clientName: 'كريم الشافعي', company: 'مجموعة الدلتا اللوجستية', amount: 58000, stage: 'جديدة', followUpDate: '2026-12-28' },
  ],
  tasks: [
    { id: 1, title: 'متابعة عقود العملاء الجدد', category: 'مبيعات', priority: 'عالية', status: 'قيد التنفيذ', dueDate: '2026-12-22' },
    { id: 2, title: 'تحديث لوحة المؤشرات التشغيلية', category: 'عمليات', priority: 'متوسطة', status: 'جديدة', dueDate: '2026-12-25' },
    { id: 3, title: 'مراجعة الأداء الأسبوعي للفريق', category: 'إدارة', priority: 'عالية', status: 'مكتملة', dueDate: '2026-12-18' },
  ],
};

function readLocalStore() {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
      if (parsed && Array.isArray(parsed.tasks) && Array.isArray(parsed.deals)) {
        return parsed;
      }
    }
  } catch (_) {}
  const initial = structuredClone(SEED_STORE);
  writeLocalStore(initial);
  return initial;
}

function writeLocalStore(store) {
  fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}

function mapTaskFromDb(row) {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    priority: row.priority || 'متوسطة',
    status: row.status || 'جديدة',
    dueDate: row.due_date || row.dueDate || '',
  };
}

function mapDealFromDb(row) {
  return {
    id: row.id,
    clientName: row.client_name || row.clientName || '',
    company: row.company || '',
    amount: Number(row.amount) || 0,
    stage: row.stage || 'جديدة',
    followUpDate: row.follow_up_date || row.followUpDate || '',
  };
}

function parseBody(raw) {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try { return JSON.parse(raw); } catch { return {}; }
  }
  return typeof raw === 'object' ? raw : {};
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  const { method } = req;
  if (method === 'OPTIONS') return res.status(204).end();

  const sbUrl = String(process.env.CRM_SUPABASE_URL || '').replace(/\/$/, '');
  const sbKey = String(process.env.CRM_SUPABASE_ANON_KEY || '');

  if (method === 'GET') {
    const store = readLocalStore();
    if (sbUrl && sbKey) {
      try {
        const headers = { apikey: sbKey, Authorization: req.headers?.authorization || `Bearer ${sbKey}` };
        const [tRes, dRes] = await Promise.all([
          fetch(`${sbUrl}/rest/v1/tasks?select=*&order=created_at.desc&limit=100`, { headers, signal: AbortSignal.timeout(3500) }),
          fetch(`${sbUrl}/rest/v1/deals?select=*&order=created_at.desc&limit=100`, { headers, signal: AbortSignal.timeout(3500) }),
        ]);
        if (tRes.ok && dRes.ok) {
          const tasks = (await tRes.json()).map(mapTaskFromDb);
          const deals = (await dRes.json()).map(mapDealFromDb);
          return res.status(200).json({
            ok: true,
            source: 'supabase',
            data: { tasksCount: tasks.length, dealsCount: deals.length, tasks, deals, integration: store.integration },
          });
        }
      } catch (_) {}
    }
    return res.status(200).json({
      ok: true,
      source: 'local_json',
      data: {
        tasksCount: store.tasks.length,
        dealsCount: store.deals.length,
        tasks: store.tasks,
        deals: store.deals,
        integration: store.integration,
      },
    });
  }

  if (method === 'POST') {
    const body = parseBody(req.body);
    const entity = String(body.entity || 'task').toLowerCase();
    const action = String(body.action || 'create').toLowerCase();
    const store = readLocalStore();

    if (action === 'toggle_integration') {
      store.integration = {
        websiteConnected: body.websiteConnected !== undefined ? Boolean(body.websiteConnected) : !store.integration.websiteConnected,
        webhookActive: true,
        lastSync: new Date().toISOString(),
      };
      writeLocalStore(store);
      return res.status(200).json({ ok: true, message: 'تم تحديث حالة ربط الموقع بنجاح', data: { integration: store.integration } });
    }

    if (entity === 'deal') {
      if (action === 'delete') {
        const id = Number(body.id);
        if (!Number.isFinite(id)) return res.status(400).json({ ok: false, message: 'معرّف الصفقة غير صالح' });
        const before = store.deals.length;
        store.deals = store.deals.filter((d) => Number(d.id) !== id);
        writeLocalStore(store);
        return res.status(200).json({ ok: true, deleted: before !== store.deals.length, message: 'تم حذف الصفقة بنجاح' });
      }

      const clientName = String(body.clientName || '').trim();
      const company = String(body.company || '').trim();
      const amount = Number(body.amount);
      const validStages = ['جديدة', 'قيد التفاوض', 'مكتملة', 'مفقودة'];
      const stage = validStages.includes(body.stage) ? body.stage : 'جديدة';
      const followUpDate = String(body.followUpDate || '').trim();

      if (!clientName || !company || !Number.isFinite(amount) || amount < 0 || !followUpDate) {
        return res.status(400).json({ ok: false, message: 'بيانات الصفقة غير مكتملة أو غير صالحة' });
      }

      if (action === 'update' && body.id != null) {
        const id = Number(body.id);
        const idx = store.deals.findIndex((d) => Number(d.id) === id);
        if (idx === -1) return res.status(404).json({ ok: false, message: 'الصفقة غير موجودة' });
        store.deals[idx] = { id, clientName, company, amount, stage, followUpDate };
        writeLocalStore(store);
        return res.status(200).json({ ok: true, message: 'تم تحديث الصفقة بنجاح', item: store.deals[idx] });
      }

      const nextId = store.deals.reduce((mx, d) => Math.max(mx, Number(d.id) || 0), 100) + 1;
      const deal = { id: nextId, clientName, company, amount, stage, followUpDate };
      store.deals.unshift(deal);
      writeLocalStore(store);
      return res.status(201).json({ ok: true, message: 'تم حفظ الصفقة بنجاح', item: deal });
    }

    // Default entity === 'task'
    if (action === 'delete') {
      const id = Number(body.id);
      if (!Number.isFinite(id)) return res.status(400).json({ ok: false, message: 'معرّف المهمة غير صالح' });
      const before = store.tasks.length;
      store.tasks = store.tasks.filter((t) => Number(t.id) !== id);
      writeLocalStore(store);
      return res.status(200).json({ ok: true, deleted: before !== store.tasks.length, message: 'تم حذف المهمة بنجاح' });
    }

    const title = String(body.title || '').trim();
    const category = String(body.category || '').trim();
    const dueDate = String(body.dueDate || '').trim();
    const validPriorities = ['منخفضة', 'متوسطة', 'عالية'];
    const validStatuses = ['جديدة', 'قيد التنفيذ', 'مكتملة'];
    const priority = validPriorities.includes(body.priority) ? body.priority : 'متوسطة';
    const status = validStatuses.includes(body.status) ? body.status : 'جديدة';

    if (!title || !category || !dueDate) {
      return res.status(400).json({ ok: false, message: 'بيانات غير مكتملة' });
    }

    if (action === 'update' && body.id != null) {
      const id = Number(body.id);
      const idx = store.tasks.findIndex((t) => Number(t.id) === id);
      if (idx === -1) return res.status(404).json({ ok: false, message: 'المهمة غير موجودة' });
      store.tasks[idx] = { id, title, category, priority, status, dueDate };
      writeLocalStore(store);
      return res.status(200).json({ ok: true, message: 'تم تحديث المهمة بنجاح', item: store.tasks[idx] });
    }

    const nextId = store.tasks.reduce((mx, t) => Math.max(mx, Number(t.id) || 0), 0) + 1;
    const task = { id: nextId, title, category, priority, status, dueDate };
    store.tasks.unshift(task);
    writeLocalStore(store);
    return res.status(201).json({ ok: true, message: 'تم حفظ المهمة بنجاح', item: task });
  }

  res.setHeader('Allow', ['GET', 'POST', 'OPTIONS']);
  return res.status(405).end(`الطريقة ${method} غير مدعومة`);
}
