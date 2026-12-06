// ملف api/app.js (Vercel Serverless ESM export default async function handler(req, res)) يتصل فعلياً بـ Supabase REST باستخدام process.env.SUPABASE_URL و process.env.SUPABASE_ANON_KEY ويدعم GET, POST, PATCH, DELETE و CORS.

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;

const supabase = (supabaseUrl && supabaseAnonKey) 
  ? createClient(supabaseUrl, supabaseAnonKey) 
  : null;

export default async function handler(req, res) {
  // CORS Headers
  res.setHeader('Access-Control-Allow-Credentials', 'true');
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

  if (!supabase) {
    return res.status(500).json({ 
      error: 'Supabase credentials missing in environment variables (SUPABASE_URL, SUPABASE_ANON_KEY)' 
    });
  }

  const { table } = req.query;
  const targetTable = table || 'patients';

  try {
    let result;
    switch (req.method) {
      case 'GET':
        result = await supabase.from(targetTable).select('*').order('created_at', { ascending: false });
        break;

      case 'POST':
        result = await supabase.from(targetTable).insert([req.body]).select();
        break;

      case 'PATCH':
        const { id, ...updates } = req.body;
        if (!id) return res.status(400).json({ error: 'Missing ID for update' });
        result = await supabase.from(targetTable).update(updates).eq('id', id).select();
        break;

      case 'DELETE':
        const { deleteId } = req.body;
        if (!deleteId) return res.status(400).json({ error: 'Missing deleteId' });
        result = await supabase.from(targetTable).delete().eq('id', deleteId);
        break;

      default:
        res.setHeader('Allow', ['GET', 'POST', 'PATCH', 'DELETE']);
        return res.status(405).end(`Method ${req.method} Not Allowed`);
    }

    if (result.error) {
      return res.status(400).json({ error: result.error.message });
    }

    return res.status(200).json({ success: true, data: result.data });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}