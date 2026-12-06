// ملف api/app.js لنظام عيادة ومركز طبي - Mahmoud Qutb Systems
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, supabaseAnonKey);

export default async function handler(req, res) {
  // تفعيل CORS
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

  const { endpoint } = req.query; // patients أو appointments

  try {
    switch (req.method) {
      case 'GET': {
        const { data, error } = await supabase.from(endpoint || 'patients').select('*');
        if (error) throw error;
        return res.status(200).json({ success: true, data });
      }
      case 'POST': {
        const { data, error } = await supabase.from(endpoint || 'patients').insert([req.body]).select();
        if (error) throw error;
        return res.status(201).json({ success: true, data });
      }
      case 'PATCH': {
        const { id, ...updates } = req.body;
        const { data, error } = await supabase.from(endpoint || 'patients').update(updates).eq('id', id).select();
        if (error) throw error;
        return res.status(200).json({ success: true, data });
      }
      case 'DELETE': {
        const { id } = req.body;
        const { data, error } = await supabase.from(endpoint || 'patients').delete().eq('id', id);
        if (error) throw error;
        return res.status(200).json({ success: true, data });
      }
      default:
        res.setHeader('Allow', ['GET', 'POST', 'PATCH', 'DELETE']);
        return res.status(405).end(`Method ${req.method} Not Allowed`);
    }
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
}