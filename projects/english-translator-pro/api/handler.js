export default async function handler(req, res) {
 if (req.method === 'GET') {
 return res.status(200).json({ status: 'active', system: 'English Translator Pro by Mahmoud Qutb' });
 }

 if (req.method === 'POST') {
 const { text, direction } = req.body;
 if (!text) {
 return res.status(400).json({ error: 'النص مطلوب للترجمة' });
 }

 // محاكاة معالجة ذكية للترجمة الفورية
 const translatedText = direction === 'ar-en' 
 ? `Translated: ${text} (Pro Verified)` 
 : `مترجم: ${text} (معتمد من المهندس محمود قطب)`;

 return res.status(200).json({ success: true, translatedText, direction });
 }

 return res.status(405).json({ error: 'الطريقة غير مدعومة' });
}