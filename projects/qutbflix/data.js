export const categories = ['الكل', 'أكشن', 'دراما', 'خيال علمي', 'كوميدي', 'وثائقي'];

export const movies = [
 {
 id: 'm1',
 title: 'سر العوالم الخفية',
 type: 'movie',
 category: 'خيال علمي',
 rating: 4.8,
 year: 2024,
 duration: 135,
 views: 1250000,
 genres: ['خيال علمي', 'أكشن', 'مغامرة'],
 description: 'رحلة ملحمية عبر الأبعاد الموازية لاكتشاف مصدر طاقة غامض يهدد بقاء البشرية.',
 videoUrl: 'https://www.w3schools.com/html/mov_bbb.mp4',
 bannerColor: '#e50914'
 },
 {
 id: 'm2',
 title: 'العد التنازلي للعدالة',
 type: 'movie',
 category: 'أكشن',
 rating: 4.6,
 year: 2023,
 duration: 118,
 views: 980000,
 genres: ['أكشن', 'إثارة', 'جريمة'],
 description: 'محقق سابق يسابق الزمن لإحباط مخطط إرهابي رقمي يكبّل البنية التحتية للمدينة.',
 videoUrl: 'https://www.w3schools.com/html/mov_bbb.mp4',
 bannerColor: '#b20710'
 },
 {
 id: 'm3',
 title: 'ضحكات وسط العاصفة',
 type: 'movie',
 category: 'كوميدي',
 rating: 4.3,
 year: 2024,
 duration: 102,
 views: 750000,
 genres: ['كوميدي', 'دراما'],
 description: 'مجموعة من الأصدقاء يفتتحون مقهى غريب في ظروف مناخية صعبة، فتحدث مواقف كوميديا لا تُنسى.',
 videoUrl: 'https://www.w3schools.com/html/mov_bbb.mp4',
 bannerColor: '#831010'
 },
 {
 id: 'm4',
 title: 'أسرار المحيط العميق',
 type: 'documentary',
 category: 'وثائقي',
 rating: 4.9,
 year: 2023,
 duration: 90,
 views: 620000,
 genres: ['وثائقي', 'طبيعة'],
 description: 'استكشاف مذهل لأعمق نقاط كوكب الأرض والكائنات البحرية الفريدة التي لم يسبق رؤيتها.',
 videoUrl: 'https://www.w3schools.com/html/mov_bbb.mp4',
 bannerColor: '#141414'
 },
 {
 id: 'm5',
 title: 'خيوط الماضي',
 type: 'series',
 category: 'دراما',
 rating: 4.7,
 year: 2024,
 duration: 50,
 views: 1500000,
 genres: ['دراما', 'غموض'],
 description: 'دراما اجتماعية مشوقة تدور حول عائلة تكشف أسراراً دفنت لأكثر من عقدين من الزمن.',
 videoUrl: 'https://www.w3schools.com/html/mov_bbb.mp4',
 bannerColor: '#221f1f'
 },
 {
 id: 'm6',
 title: 'سرعتنا القصوى',
 type: 'movie',
 category: 'أكشن',
 rating: 4.5,
 year: 2024,
 duration: 112,
 views: 890000,
 genres: ['أكشن', 'رياضة'],
 description: 'متسابق شوارع يجد نفسه في بطولة عالمية خطيرة حيث الفوز يعني النجاة.',
 videoUrl: 'https://www.w3schools.com/html/mov_bbb.mp4',
 bannerColor: '#b81d24'
 }
];

export const plans = {
 basic: { name: 'أساسي', monthlyPrice: 99, resolution: '720p', screens: 1 },
 standard: { name: 'قياسي', monthlyPrice: 159, resolution: '1080p', screens: 2 },
 premium: { name: 'بريميوم', monthlyPrice: 199, resolution: '4K+HDR', screens: 4 }
};
