/**
 * Profit Engine Financial Equations Module
 * Autonomous Senior Full-Stack Software Engineer - Mr. Joker
 */

export function calculateNetProfit(revenue, totalExpenses) {
 const rev = Number(revenue);
 const exp = Number(totalExpenses);
 if (isNaN(rev) || isNaN(exp)) throw new Error("Invalid input types");
 return Number((rev - exp).toFixed(2));
}

export function calculateProfitMargin(netProfit, revenue) {
 const np = Number(netProfit);
 const rev = Number(revenue);
 if (isNaN(np) || isNaN(rev)) throw new Error("Invalid input types");
 if (rev === 0) return 0;
 return Number(((np / rev) * 100).toFixed(2));
}

export function calculateBreakEvenPoint(fixedCosts, pricePerUnit, variableCostPerUnit) {
 const fc = Number(fixedCosts);
 const price = Number(pricePerUnit);
 const vc = Number(variableCostPerUnit);
 if (isNaN(fc) || isNaN(price) || isNaN(vc)) throw new Error("Invalid input types");
 const contributionMargin = price - vc;
 if (contributionMargin <= 0) throw new Error("Price per unit must be greater than variable cost per unit");
 return Number((fc / contributionMargin).toFixed(2));
}
