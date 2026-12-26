import {
  calculateMinHourlyRate,
  calculateProjectBufferHours,
  calculateGrossPriceFromNet,
  calculateNetProfit,
  calculateProfitMargin,
  calculateProjectROI,
  evaluateOfferRecommendation
} from './equations.js';

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('calculator-form');
  if (!form) return;

  const updateCalculations = () => {
    const desiredMonthlyIncome = parseFloat(document.getElementById('desiredMonthlyIncome')?.value || 0);
    const billableHoursPerWeek = parseFloat(document.getElementById('billableHoursPerWeek')?.value || 0);
    const overheadMonthly = parseFloat(document.getElementById('overheadMonthly')?.value || 0);
    const estimatedHours = parseFloat(document.getElementById('estimatedHours')?.value || 0);
    const offeredPrice = parseFloat(document.getElementById('offeredPrice')?.value || 0);
    const scopeRiskFactor = parseFloat(document.getElementById('scopeRiskFactor')?.value || 1);
    const platformFeePercent = parseFloat(document.getElementById('platformFeePercent')?.value || 0);
    const clientRatingScore = parseFloat(document.getElementById('clientRatingScore')?.value || 5);
    const urgentDeadlineDays = parseFloat(document.getElementById('urgentDeadlineDays')?.value || 7);

    // 1. Min Hourly Rate
    const minHourlyRate = calculateMinHourlyRate(desiredMonthlyIncome, overheadMonthly, billableHoursPerWeek);
    
    // 2. Total Hours with Risk Buffer
    const totalRiskHours = calculateProjectBufferHours(estimatedHours, scopeRiskFactor);
    
    // 3. Target Cost for project
    const minNetPriceNeeded = totalRiskHours * minHourlyRate;
    const suggestedPrice = calculateGrossPriceFromNet(minNetPriceNeeded, platformFeePercent);

    // 4. Analysis of offered price (or suggested if offered is 0)
    const priceToAnalyze = offeredPrice > 0 ? offeredPrice : suggestedPrice;
    const netProfit = calculateNetProfit(priceToAnalyze, minNetPriceNeeded, platformFeePercent);
    const profitMargin = calculateProfitMargin(priceToAnalyze, minNetPriceNeeded, platformFeePercent);
    const roiRatio = calculateProjectROI(priceToAnalyze, totalRiskHours, minHourlyRate);

    const rec = evaluateOfferRecommendation({
      offeredPrice: priceToAnalyze,
      minSuggestedPrice: suggestedPrice,
      netProfit,
      profitMargin,
      clientRating: clientRatingScore,
      deadlineDays: urgentDeadlineDays
    });

    // DOM Updates
    document.getElementById('res-minHourlyRate').textContent = `${minHourlyRate.toFixed(2)}`;
    document.getElementById('res-suggestedPrice').textContent = `${suggestedPrice.toFixed(2)}`;
    document.getElementById('res-netProfit').textContent = `${netProfit.toFixed(2)}`;
    document.getElementById('res-profitMargin').textContent = `${profitMargin.toFixed(1)}%`;
    document.getElementById('res-roi').textContent = `${roiRatio.toFixed(2)}x`;
    
    const recElem = document.getElementById('res-recommendation');
    const recDetailElem = document.getElementById('res-recDetail');
    if (recElem) {
      recElem.textContent = `${rec.badge} ${rec.status}`;
      recElem.style.color = rec.color;
    }
    if (recDetailElem) {
      recDetailElem.textContent = rec.details;
    }
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    updateCalculations();
  });

  form.addEventListener('input', () => {
    updateCalculations();
  });

  // Initial calculation
  updateCalculations();
});
