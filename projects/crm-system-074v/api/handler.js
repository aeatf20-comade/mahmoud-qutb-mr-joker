export default async function handler(req, res) {
 const { method } = req;

 if (method === 'GET') {
 return res.status(200).json({
 ok: true,
 data: {
 tasksCount: 3,
 tasks: [
 { id: 1, title: 'متابعة عقود العملاء الجدد', category: 'مبيعات', priority: 'عالية', status: 'قيد التنفيذ', dueDate: '2025-03-01' },
 { id: 2, title: 'تحديث لوحة المؤشرات التشغيلية', category: 'عمليات', priority: 'متوسطة', status: 'جديدة', dueDate: '2025-03-05' },
 { id: 3, title: 'مراجعة الأداء الأسبوعي للفريق', category: 'إدارة', priority: 'عالية', status: 'مكتملة', dueDate: '2025-02-28' }
 ]
 }
 });
 }

 if (method === 'POST') {
 const { action, title, category, dueDate } = req.body || {};
 if (action === 'delete') {
 return res.status(200).json({ ok: true, message: 'تم حذف المهمة بنجاح' });
 }
 if (!title || !category || !dueDate) {
 return res.status(400).json({ ok: false, message: 'بيانات غير مكتملة' });
 }
 return res.status(201).json({ ok: true, message: 'تم حفظ المهمة بنجاح' });
 }

 res.setHeader('Allow', ['GET', 'POST']);
 return res.status(405).end(`الطريقة ${method} غير مدعومة`);
}