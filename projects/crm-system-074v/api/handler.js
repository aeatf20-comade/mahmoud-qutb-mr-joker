export default async function handler(req, res) {
 const { method } = req;

 if (method === 'GET') {
 return res.status(200).json({
 status: 'success',
 message: 'تم الاتصال بخادم Mahmoud Qutb CRM بنجاح',
 data: {
 clientsCount: 1240,
 dealsCount: 85,
 revenue: 45200
 }
 });
 }

 if (method === 'POST') {
 const body = req.body || {};
 return res.status(201).json({
 status: 'success',
 message: 'تم حفظ البيانات بنجاح',
 receivedData: body
 });
 }

 res.setHeader('Allow', ['GET', 'POST']);
 return res.status(405).end(`الطريقة ${method} غير مدعومة`);
}