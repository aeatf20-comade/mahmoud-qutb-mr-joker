export default async function handler(req, res) {
 if (req.method === 'GET') {
 return res.status(200).json({
 ok: true,
 success: true,
 operations: [
 { id: 1, name: 'تطوير منصة Let\'s English', owner: 'محمود قطب', status: 'جاري التنفيذ' },
 { id: 2, name: 'ربط نظام الدفع الإلكتروني', owner: 'فريق العمليات', status: 'مكتمل' }
 ],
 sales: [
 { id: 1, client: 'أكاديمية المستقبل', value: '$4,200', status: 'مؤكدة' },
 { id: 2, client: 'شركة البرمجيات المتقدمة', value: '$8,300', status: 'قيد التفاوض' }
 ],
 support: [
 { id: '#201', issue: 'استفسار عن واجهة المستخدم', priority: 'متوسطة' },
 { id: '#202', issue: 'تحديث بيانات الدخول', priority: 'عالية' }
 ]
 });
 }
 if (req.method === 'POST') {
 const body = req.body || {};
 if (!body.title || typeof body.title !== 'string' || body.title.trim() === '') {
 return res.status(400).json({
 ok: false,
 error: 'عنوان العنصر مطلوب'
 });
 }
 return res.status(200).json({
 ok: true,
 success: true,
 message: 'تم إضافة البيانات بنجاح'
 });
 }
 return res.status(405).json({ ok: false, error: 'الطريقة غير مدعومة' });
}
