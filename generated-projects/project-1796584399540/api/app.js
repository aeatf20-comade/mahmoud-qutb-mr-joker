// ملف api/app.js (Vercel Serverless ESM export default async function handler(req, res))
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;

const supabase = createClient(supabaseUrl, supabaseAnonKey);

export default async function handler(req, res) {
  // تفعيل CORS بالكامل
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  const { method, query, body } = req;
  const targetTable = query.table || 'patients';

  // التحقق من صحة اسم الجدول لمنع حقن البيانات
  const allowedTables = ['patients', 'doctors', 'appointments'];
  if (!allowedTables.includes(targetTable)) {
    return res.status(400).json({ error: 'Invalid table target specified.' });
  }

  try {
    let response;
    switch (method) {
      case 'GET':
        if (query.id) {
          response = await supabase.from(targetTable).select('*').eq('id', query.id).single();
        } else {
          response = await supabase.from(targetTable).select('*').order('created_at', { ascending: false });
        }
        break;

      case 'POST':
        response = await supabase.from(targetTable).insert([body]).select();
        break;

      case 'PATCH':
        if (!query.id) {
          return res.status(400).json({ error: 'Missing ID parameter for update.' });
        }
        response = await supabase.from(targetTable).update(body).eq('id', query.id).select();
        break;

      case 'DELETE':
        if (!query.id) {
          return res.status(400).json({ error: 'Missing ID parameter for deletion.' });
        }
        response = await supabase.from(targetTable).delete().eq('id', query.id);
        break;

      default:
        res.setHeader('Allow', ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS']);
        return res.status(405).end(`Method ${method} Not Allowed`);
    }

    if (response.error) {
      return res.status(400).json({ error: response.error.message });
    }

    return res.status(200).json({ success: true, data: response.data });
  } catch (err) {
    return res.status(500).json({ error: 'Internal Server Error', details: err.message });
  }
}