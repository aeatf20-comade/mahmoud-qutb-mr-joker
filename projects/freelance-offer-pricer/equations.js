/**
 * معادلات تسعير عروض العمل والخدمات الحرة (Freelance Offer & Project Pricing Equations)
 */

/**
 * 1. حساب سعر الساعة الأساسي للمستقل بناءً على الهدف المالي الشهري والمصاريف والساعات الفعلية القابلة للفوترة
 * @param {number} monthlyTargetIncome - الدخل الشهري المستهدف الصافي
 * @param {number} monthlyExpenses - المصاريف التشغيلية والشخصية الشهرية
 * @param {number} workingHoursPerWeek - إجمالي ساعات العمل الأسبوعية (مثلاً 40)
 * @param {number} billableRatio - نسبة الساعات القابلة للفوترة (مثلاً 0.7 = 70% من الساعات للعمل الفعلي على مشاريع)
 * @param {number} vacationWeeksPerYear - أسابيع الإجازات السنوية (مثلاً 4)
 * @returns {object} { minimumHourlyRate, recommendedHourlyRate, totalAnnualTarget }
 */
export function calculateMinHourlyRate(monthlyTargetIncome, monthlyExpenses, billableHoursPerWeek) {
  const income = Math.max(0, Number(monthlyTargetIncome) || 0);
  const expenses = Math.max(0, Number(monthlyExpenses) || 0);
  const hours = Math.max(1, Number(billableHoursPerWeek) || 40);
  const monthlyBillable = hours * 4.33;
  if (monthlyBillable <= 0) return 0;
  return Math.round(((income + expenses) / monthlyBillable) * 100) / 100;
}

export function calculateProjectBufferHours(estimatedHours, scopeRiskFactor) {
  const hours = Math.max(0, Number(estimatedHours) || 0);
  const factor = Math.max(1, Number(scopeRiskFactor) || 1);
  return Math.round(hours * factor * 10) / 10;
}

export function calculateGrossPriceFromNet(netPriceNeeded, platformFeePercent) {
  const net = Math.max(0, Number(netPriceNeeded) || 0);
  const fee = Math.max(0, Math.min(99, Number(platformFeePercent) || 0)) / 100;
  if (fee >= 1) return net;
  return Math.round((net / (1 - fee)) * 100) / 100;
}

export function calculateNetProfit(totalRevenue, totalExpenses) {
  const rev = Math.max(0, Number(totalRevenue) || 0);
  const exp = Math.max(0, Number(totalExpenses) || 0);
  return Math.round((rev - exp) * 100) / 100;
}

export function calculateProfitMargin(netProfit, totalRevenue) {
  const net = Number(netProfit) || 0;
  const rev = Math.max(1, Number(totalRevenue) || 1);
  return Math.round((net / rev) * 1000) / 10;
}

export function calculateProjectROI(netGain, projectPrice) {
  const gain = Number(netGain) || 0;
  const price = Math.max(1, Number(projectPrice) || 1);
  return Math.round((gain / price) * 100) / 100;
}

export function evaluateOfferRecommendation(score) {
  const s = Number(score) || 5;
  if (s >= 8) {
    return { badge: "🔥", status: "ممتاز وموصى به بقوة", color: "#10b981", details: "العرض يحقق عائداً رائعاً ويستحق القبول الفوري." };
  } else if (s >= 5) {
    return { badge: "⚡", status: "جيد ولكن يحتاج تفاوض", color: "#f59e0b", details: "العرض مقبول، يمكنك تحسين بعض الشروط أو تقليل النطاق قليلاً." };
  } else {
    return { badge: "⚠️", status: "مخاطرة عالية / غير مناسب", color: "#ef4444", details: "العرض لا يغطي التكاليف بشكل مناسب، يفضل الرفض أو تعديل السعر." };
  }
}

export function calculateHourlyRate(monthlyTargetIncome, monthlyExpenses, workingHoursPerWeek = 40, billableRatio = 0.7, vacationWeeksPerYear = 4) {
  const income = Math.max(0, Number(monthlyTargetIncome) || 0);
  const expenses = Math.max(0, Number(monthlyExpenses) || 0);
  const totalMonthlyTarget = income + expenses;
  const totalAnnualTarget = totalMonthlyTarget * 12;

  const workingWeeks = Math.max(1, 52 - Math.max(0, Number(vacationWeeksPerYear) || 0));
  const totalWeeklyHours = Math.max(1, Number(workingHoursPerWeek) || 1);
  const ratio = Math.min(1, Math.max(0.1, Number(billableRatio) || 0.7));

  const annualBillableHours = workingWeeks * totalWeeklyHours * ratio;

  if (annualBillableHours <= 0) {
    return { minimumHourlyRate: 0, recommendedHourlyRate: 0, totalAnnualTarget };
  }

  const minimumHourlyRate = totalAnnualTarget / annualBillableHours;
  // سعر موصى به يغطي الادخار والتقلبات (+25% هامش أمان)
  const recommendedHourlyRate = minimumHourlyRate * 1.25;

  return {
    minimumHourlyRate: Math.round(minimumHourlyRate * 100) / 100,
    recommendedHourlyRate: Math.round(recommendedHourlyRate * 100) / 100,
    totalAnnualTarget: Math.round(totalAnnualTarget * 100) / 100,
    annualBillableHours: Math.round(annualBillableHours)
  };
}

/**
 * 2. حساب التكلفة السعرية الإجمالية لمشروع أو عرض عمل مع التعقيد والمخاطر والضرائب
 * @param {number} hourlyRate - سعر الساعة المعتمَد
 * @param {number} estimatedHours - الساعات التقديرية للمشروع
 * @param {number} complexityMultiplier - معامل التعقيد (1.0 عادي, 1.3 متوسط, 1.6 معقد)
 * @param {number} riskBufferPercentage - نسبة هامش الطوارئ/المخاطر (مثلاً 15 = 15%)
 * @param {number} taxRatePercentage - نسبة الضرائب أو العمولة (مثلاً 14 = 14%)
 * @returns {object} { baseCost, adjustedCost, riskAmount, taxAmount, finalPrice }
 */
export function calculateProjectCost(hourlyRate, estimatedHours, complexityMultiplier = 1.0, riskBufferPercentage = 15, taxRatePercentage = 0) {
  const rate = Math.max(0, Number(hourlyRate) || 0);
  const hours = Math.max(0, Number(estimatedHours) || 0);
  const mult = Math.max(0.5, Number(complexityMultiplier) || 1.0);
  const riskPct = Math.max(0, Number(riskBufferPercentage) || 0) / 100;
  const taxPct = Math.max(0, Number(taxRatePercentage) || 0) / 100;

  const baseCost = rate * hours;
  const adjustedCost = baseCost * mult;
  const riskAmount = adjustedCost * riskPct;
  const subtotal = adjustedCost + riskAmount;
  const taxAmount = subtotal * taxPct;
  const finalPrice = subtotal + taxAmount;

  return {
    baseCost: Math.round(baseCost * 100) / 100,
    adjustedCost: Math.round(adjustedCost * 100) / 100,
    riskAmount: Math.round(riskAmount * 100) / 100,
    taxAmount: Math.round(taxAmount * 100) / 100,
    finalPrice: Math.round(finalPrice * 100) / 100
  };
}

/**
 * 3. توليد حزم التسعير الثلاثية (أساسي - قياسي - متقدم / Tiered Pricing)
 * @param {number} baseProjectPrice - سعر المشروع الإجمالي الأساسي
 * @returns {object} { basic, standard, premium }
 */
export function generatePricingTiers(baseProjectPrice) {
  const price = Math.max(0, Number(baseProjectPrice) || 0);

  const basic = Math.round(price * 0.7 * 100) / 100;
  const standard = Math.round(price * 1.0 * 100) / 100;
  const premium = Math.round(price * 1.6 * 100) / 100;

  return {
    basic: {
      price: basic,
      title: "الباقة الأساسية (Minimum Viable Solution)",
      description: "تغطي الميزات الرئيسية فقط بدون إضافات ومع تسليم قياسي."
    },
    standard: {
      price: standard,
      title: "الباقة القياسية (Recommended Solution)",
      description: "تتضمن الحل الكامل المتفق عليه مع دعم فني وضمان جودة لمدة شهر."
    },
    premium: {
      price: premium,
      title: "الباقة المتقدمة (VIP Enterprise Solution)",
      description: "تتضمن كافة الميزات + تسليم سريع + دعم 3 أشهر + تحسينات الأداء والتسويق."
    }
  };
}

/**
 * 4. حساب العائد على الاستثمار للعميل (Client ROI Estimation)
 * @param {number} estimatedValueGain - القيمة المالية المتوقع أن يحققها المشروع للعميل
 * @param {number} projectPrice - سعر العرض المقترح للمشروع
 * @returns {object} { netGain, roiPercentage, paybackMonths }
 */
export function calculateClientROI(estimatedValueGain, projectPrice) {
  const gain = Math.max(0, Number(estimatedValueGain) || 0);
  const price = Math.max(0, Number(projectPrice) || 0);

  const netGain = gain - price;
  const roiPercentage = price > 0 ? ((netGain / price) * 100) : 0;
  
  return {
    netGain: Math.round(netGain * 100) / 100,
    roiPercentage: Math.round(roiPercentage * 10) / 10
  };
}

/**
 * 5. حساب إجمالي تكلفة المشروع مباشرة
 */
export function calculateProjectTotal(hourlyRate, estimatedHours, markup = 1.0) {
  const rate = Math.max(0, Number(hourlyRate) || 0);
  const hours = Math.max(0, Number(estimatedHours) || 0);
  const m = Math.max(0, Number(markup) || 1.0);
  return Math.round(rate * hours * m * 100) / 100;
}

/**
 * 6. حساب نقطة التعادل للمستقل
 */
export function calculateBreakEven(monthlyExpenses, hourlyRate) {
  const expenses = Math.max(0, Number(monthlyExpenses) || 0);
  const rate = Math.max(1, Number(hourlyRate) || 1);
  return Math.round((expenses / rate) * 10) / 10;
}
