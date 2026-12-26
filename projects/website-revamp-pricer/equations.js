/**
 * Website Revamp & Modification Pricing Engine
 * محرك حساب تكلفة وتفاصيل تعديل وتطوير المواقع الإلكترونية
 */

export const SITE_TYPES = {
  landing: { label: 'صفحة هبوط (Landing Page)', baseHours: 8, baseRate: 15 },
  corporate: { label: 'موقع تعريفي / شركات (Corporate)', baseHours: 18, baseRate: 18 },
  ecommerce: { label: 'متجر إلكتروني (E-commerce)', baseHours: 32, baseRate: 22 },
  webapp: { label: 'منصة ويب / تطبيق ويب (Web App / SaaS)', baseHours: 45, baseRate: 25 },
  blog: { label: 'مدونة / مجلة إخبارية (Blog / Magazine)', baseHours: 12, baseRate: 16 }
};

export const SCOPE_LEVELS = {
  minor: { label: 'تعديلات طفيفة (نصوص، صور، ألوان، هوامش)', multiplier: 0.6, daysFactor: 0.5 },
  moderate: { label: 'تعديلات متوسطة (إعادة تصميم أقسام + تحسين تجاوب + تصليح أخطاء)', multiplier: 1.0, daysFactor: 1.0 },
  major: { label: 'تطوير شامل (Redesign كامل + تحسين أداء + ميزات برمجية جديدة)', multiplier: 1.75, daysFactor: 1.8 },
  overhaul: { label: 'إعادة بناء كود وتحديث تقني كامل (Legacy Refactoring)', multiplier: 2.4, daysFactor: 2.5 }
};

export const ADDON_SERVICES = {
  speed_opt: { id: 'speed_opt', label: 'تسريع الموقع ورفع نقاط Core Web Vitals', price: 90, hours: 6 },
  seo_audit: { id: 'seo_audit', label: 'تهيئة السيو التقني وميتا تاج وSchema Data', price: 80, hours: 5 },
  payment_gateway: { id: 'payment_gateway', label: 'ربط بوابة دفع إلكتروني جديدة', price: 120, hours: 8 },
  security_hardening: { id: 'security_hardening', label: 'حماية أمنية وتنظيف ملفات وثغرات وتفعيل SSL/Headers', price: 75, hours: 4 },
  mobile_responsive: { id: 'mobile_responsive', label: 'ضبط التجاوب الكامل للشاشات والموبايل', price: 85, hours: 6 },
  cms_integration: { id: 'cms_integration', label: 'لوحة تحكم ديناميكية / ربط Strapi أو WordPress API', price: 150, hours: 10 },
  arabic_rtl: { id: 'arabic_rtl', label: 'تعريب كامل وتحويل القالب لـ RTL متناسق', price: 70, hours: 5 },
  analytics_pixels: { id: 'analytics_pixels', label: 'ربط Google Analytics 4 وPixel وTag Manager', price: 50, hours: 3 }
};

export const URGENCY_MODIFIERS = {
  normal: { label: 'عادي (الجدول الافتراضي)', multiplier: 1.0, dayDivisor: 1.0 },
  fast: { label: 'سريع (تسليم في نصف المدة)', multiplier: 1.3, dayDivisor: 0.5 },
  emergency: { label: 'طارئ وخلال 24-48 ساعة (Weekend/Overnight)', multiplier: 1.7, dayDivisor: 0.25 }
};

export const MAINTENANCE_TIERS = {
  none: { label: 'بدون خطة صيانة', monthlyRate: 0 },
  basic: { label: 'صيانة أساسية (نسخ احتياطي + تحديثات شهرية)', monthlyRate: 35 },
  pro: { label: 'صيانة متقدمة (مراقبة 24/7 + دعم 10 ساعات)', monthlyRate: 95 },
  enterprise: { label: 'صيانة مؤسسية (تطوير مستمر وأولوية قصوى)', monthlyRate: 220 }
};

/**
 * يحسب السعر الأساسي للتعديل بناءً على نوع الموقع ونطاق التعديل
 */
export function calculateBaseScope(siteTypeKey, scopeKey) {
  const site = SITE_TYPES[siteTypeKey] || SITE_TYPES.corporate;
  const scope = SCOPE_LEVELS[scopeKey] || SCOPE_LEVELS.moderate;

  const estimatedHours = Math.round(site.baseHours * scope.multiplier);
  const basePrice = Math.round(estimatedHours * site.baseRate);
  const baseDays = Math.max(1, Math.round((estimatedHours / 6) * scope.daysFactor));

  return {
    siteType: site.label,
    scope: scope.label,
    estimatedHours,
    baseRate: site.baseRate,
    basePrice,
    baseDays
  };
}

/**
 * يحسب تكلفة الخدمات الإضافية المحددة
 */
export function calculateAddons(selectedAddonKeys = []) {
  if (!Array.isArray(selectedAddonKeys)) {
    return { totalAddonsPrice: 0, totalAddonsHours: 0, items: [] };
  }

  let totalAddonsPrice = 0;
  let totalAddonsHours = 0;
  const items = [];

  for (const key of selectedAddonKeys) {
    if (ADDON_SERVICES[key]) {
      const addon = ADDON_SERVICES[key];
      totalAddonsPrice += addon.price;
      totalAddonsHours += addon.hours;
      items.push({ id: key, label: addon.label, price: addon.price, hours: addon.hours });
    }
  }

  return {
    totalAddonsPrice,
    totalAddonsHours,
    items
  };
}

/**
 * حساب خطة الصيانة المقترحة
 */
export function calculateMaintenance(tierKey = 'none', months = 0) {
  const tier = MAINTENANCE_TIERS[tierKey] || MAINTENANCE_TIERS.none;
  const safeMonths = Math.max(0, parseInt(months, 10) || 0);
  
  // خصم 15% إذا كان الاشتراك 6 أشهر أو أكثر
  const discountRate = safeMonths >= 12 ? 0.20 : (safeMonths >= 6 ? 0.15 : 0);
  const gross = tier.monthlyRate * safeMonths;
  const discountAmount = Math.round(gross * discountRate);
  const netTotal = Math.max(0, gross - discountAmount);

  return {
    tier: tier.label,
    monthlyRate: tier.monthlyRate,
    months: safeMonths,
    discountPercent: discountRate * 100,
    discountAmount,
    netTotal
  };
}

/**
 * حساب عرض السعر الشامل المتكامل
 */
export function calculateTotalQuotation(params = {}) {
  const {
    siteType = 'corporate',
    scope = 'moderate',
    addons = [],
    urgency = 'normal',
    maintenanceTier = 'none',
    maintenanceMonths = 0,
    clientDiscountPercent = 0,
    currency = 'USD'
  } = params;

  const baseCalc = calculateBaseScope(siteType, scope);
  const addonsCalc = calculateAddons(addons);
  const urgencyConfig = URGENCY_MODIFIERS[urgency] || URGENCY_MODIFIERS.normal;

  const subtotalBeforeUrgency = baseCalc.basePrice + addonsCalc.totalAddonsPrice;
  const urgencySurcharge = Math.round(subtotalBeforeUrgency * (urgencyConfig.multiplier - 1.0));
  const subtotalWithUrgency = subtotalBeforeUrgency + urgencySurcharge;

  const safeDiscount = Math.min(50, Math.max(0, Number(clientDiscountPercent) || 0));
  const discountAmount = Math.round(subtotalWithUrgency * (safeDiscount / 100));
  const finalDevelopmentPrice = Math.max(0, subtotalWithUrgency - discountAmount);

  const maintenanceCalc = calculateMaintenance(maintenanceTier, maintenanceMonths);
  const grandTotal = finalDevelopmentPrice + maintenanceCalc.netTotal;

  // حساب وقت الإنجاز المقدر بالأيام
  const totalHours = baseCalc.estimatedHours + addonsCalc.totalAddonsHours;
  const rawDays = (baseCalc.baseDays + Math.ceil(addonsCalc.totalAddonsHours / 5)) * urgencyConfig.dayDivisor;
  const estimatedDeliveryDays = Math.max(1, Math.round(rawDays));

  // تحويل العملات للمرجعية (سعر صرف تقديري للجنيه المصري والدولار والريال)
  const conversionRates = {
    USD: 1,
    EGP: 50.0,
    SAR: 3.75
  };
  const rate = conversionRates[currency] || 1;

  return {
    currency,
    exchangeRate: rate,
    baseScope: baseCalc,
    addons: addonsCalc,
    urgency: {
      type: urgency,
      label: urgencyConfig.label,
      multiplier: urgencyConfig.multiplier,
      surcharge: urgencySurcharge
    },
    subtotalBeforeUrgency,
    subtotalWithUrgency,
    discount: {
      percentage: safeDiscount,
      amount: discountAmount
    },
    finalDevelopmentPrice,
    maintenance: maintenanceCalc,
    grandTotal,
    convertedGrandTotal: Math.round(grandTotal * rate),
    totalHours,
    estimatedDeliveryDays
  };
}

/**
 * توفير 3 باقات جاهزة سريعة لمقارنة الأسعار فوراً
 */
export function getPredefinedPackages() {
  return [
    {
      id: 'quick_fix',
      name: 'باقة التعديلات السريعة (Quick Fix)',
      badge: 'الأسرع والأوفر',
      targetSite: 'landing',
      scope: 'minor',
      addons: ['speed_opt', 'mobile_responsive'],
      urgency: 'normal',
      approxPriceUSD: 230,
      approxDays: 3,
      features: [
        'إصلاح مشاكل التجاوب على شاشات الموبايل',
        'تسريع تحميل الموقع وضغط الصور',
        'تعديل النصوص وتحديث وسائل التواصل',
        'فحص واختبار على مختلف المتصفحات'
      ]
    },
    {
      id: 'pro_revamp',
      name: 'باقة التطوير والتحسين الاحترافي (Pro Revamp)',
      badge: 'الأكثر طلباً وتفضيلاً',
      popular: true,
      targetSite: 'corporate',
      scope: 'moderate',
      addons: ['speed_opt', 'seo_audit', 'mobile_responsive', 'arabic_rtl'],
      urgency: 'normal',
      approxPriceUSD: 640,
      approxDays: 7,
      features: [
        'تحديث وتنسيق واجهة المستخدم وتجربة الاستخدام (UI/UX)',
        'تسريع بنسبة تفوق 85+ على Google PageSpeed',
        'تهيئة سيو داخلي وبناء Schema Data كاملة',
        'ضبط التعريب والتجاوب بنسبة 100%',
        'دعم فني وضمان أسبوعين بعد التسليم'
      ]
    },
    {
      id: 'full_overhaul',
      name: 'باقة التحول الرقمي وإعادة البناء الشاملة (Full Modernization)',
      badge: 'للمتاجر والمشاريع الكبيرة',
      targetSite: 'ecommerce',
      scope: 'major',
      addons: ['speed_opt', 'seo_audit', 'payment_gateway', 'security_hardening', 'analytics_pixels'],
      urgency: 'normal',
      approxPriceUSD: 1650,
      approxDays: 16,
      features: [
        'إعادة هيكلة وتطوير شاملة لواجهة ومحرك الموقع',
        'دمج وتأمين بوابات الدفع الإلكتروني',
        'تأمين عالي ضد الثغرات وتثبيت شهادات الأمان',
        'تتبع وتحليلات متقدمة لرحلة العميل GA4 / Meta',
        'ضمان ودعم فني مستمر لمدة شهر كامل'
      ]
    }
  ];
}
