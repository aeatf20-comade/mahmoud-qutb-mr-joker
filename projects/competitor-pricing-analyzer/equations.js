export function calculateAveragePrice(prices) {
  if (!prices || prices.length === 0) return 0;
  const sum = prices.reduce((acc, p) => acc + p, 0);
  return Number((sum / prices.length).toFixed(2));
}

export function calculatePriceDifference(price, avg) {
  return Number((price - avg).toFixed(2));
}

export function calculateProfitMargin(avg, cost) {
  if (avg <= 0) return 0;
  return Number(((avg - cost) / avg * 100).toFixed(2));
}