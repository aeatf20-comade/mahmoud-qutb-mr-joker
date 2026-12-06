// ملف api/app.js - Mahmoud Qutb Systems Backend API
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;

const supabase = createClient(supabaseUrl, supabaseAnonKey);

export default async function handler(req, res) {
  // تفعيل CORS بالكامل لضمان الربط مع Vercel ومصادر الإدارة الخارجية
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

  const { method, query, body } = req;
  const targetTable = query.table || 'crm_leads';

  try {
    let result;

    switch (method) {
      case 'GET':
        let queryBuilder = supabase.from(targetTable).select('*');
        if (query.id) {
          queryBuilder = queryBuilder.eq('id', query.id);
        }
        const { data: getData, error: getError } = await queryBuilder;
        if (getError) throw getError;
        result = getData;
        break;

      case 'POST':
        const { data: postData, error: postError } = await supabase
          .from(targetTable)
          .insert([body])
          .select();
        if (postError) throw postError;
        result = postData;
        break;

      case 'PATCH':
        if (!query.id) {
          return res.status(400).json({ error: 'Missing ID for update operation' });
        }
        const { data: patchData, error: patchError } = await supabase
          .from(targetTable)
          .update(body)
          .eq('id', query.id)
          .select();
        if (patchError) throw patchError;
        result = patchData;
        break;

      case 'DELETE':
        if (!query.id) {
          return res.status(400).json({ error: 'Missing ID for delete operation' });
        }
        const { data: deleteData, error: deleteError } = await supabase
          .from(targetTable)
          .delete()
          .eq('id', query.id);
        if (deleteError) throw deleteError;
        result = { success: true, deleted: deleteData };
        break;

      default:
        res.setHeader('Allow', ['GET', 'POST', 'PATCH', 'DELETE']);
        return res.status(405).end(`Method ${method} Not Allowed`);
    }

    return res.status(200).json({
      success: true,
      system: 'Mahmoud Qutb Systems - CRM Core',
      timestamp: new Date().toISOString(),
      data: result
    });

  } catch (error) {
    console.error('API Error:', error.message);
    return res.status(500).json({
      success: false,
      error: error.message,
      system: 'Mahmoud Qutb Systems'
    });
  }
}