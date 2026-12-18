export default async function handler(req, res) {
 if (req.method === 'GET') {
 return res.status(200).json({ ok: true, message: 'تم جلب المحتوى بنجاح' });
 }
 
 if (req.method === 'POST') {
 if (!req.body || !req.body.title) {
 return res.status(400).json({ ok: false, error: 'عنوان الفيلم مطلوب' });
 }
 return res.status(200).json({ ok: true, message: 'تم إضافة الفيلم' });
 }

 return res.status(405).json({ ok: false, message: 'طريقة غير مسموح بها' });
}