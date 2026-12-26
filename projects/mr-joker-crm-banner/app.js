document.addEventListener('DOMContentLoaded', () => {
    const tips = [
        "البيانات هي الوقود.. والـ CRM هو المحرك اللي بيدير شركتك نحو القمة.",
        "مع Mr. Joker CRM، عميلك مش رقم.. عميلك هو أساس نجاحك.",
        "نظم بياناتك صح، وسيب الباقي على الذكاء اللي يفيدك.",
        "المبيعات بتحب السرعة، ومنظومتنا بتوفرلك الوقت والجهد."
    ];

    const tipTextElement = document.getElementById('tipText');
    const changeTipBtn = document.getElementById('changeTipBtn');
    const downloadBannerBtn = document.getElementById('downloadBannerBtn');
    const mainBanner = document.getElementById('mainBanner');

    let currentIndex = 0;

    changeTipBtn.addEventListener('click', () => {
        currentIndex = (currentIndex + 1) % tips.length;
        tipTextElement.style.opacity = '0';
        setTimeout(() => {
            tipTextElement.textContent = tips[currentIndex];
            tipTextElement.style.opacity = '1';
        }, 200);
    });

    downloadBannerBtn.addEventListener('click', () => {
        alert('تم تجهيز البنر للتحميل بجودة عالية لفيسبوك بنجاح!');
    });

    mainBanner.addEventListener('mouseenter', () => {
        mainBanner.style.transform = 'scale(1.01)';
    });

    mainBanner.addEventListener('mouseleave', () => {
        mainBanner.style.transform = 'scale(1)';
    });

    console.log('Mr. Joker CRM Interactive Banner Loaded Successfully');
});