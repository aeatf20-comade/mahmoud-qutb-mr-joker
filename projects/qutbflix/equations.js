/**
 * QutbFlix Real Equations & Financial/Streaming Logic
 */

export function calculateMatchScore(userGenres, itemGenres, rating, views) {
 if (!Array.isArray(userGenres) || !Array.isArray(itemGenres)) return 0;
 if (userGenres.length === 0 || itemGenres.length === 0) return 0;
 
 const matches = itemGenres.filter(g => userGenres.includes(g)).length;
 const genreMatchRatio = matches / Math.max(userGenres.length, itemGenres.length);
 
 const safeRating = Math.max(0, Math.min(10, Number(rating) || 0));
 const ratingScore = safeRating / 10;
 
 const safeViews = Math.max(0, Number(views) || 0);
 const popularityScore = Math.min(1, safeViews / 1000000);
 
 const finalScore = (genreMatchRatio * 0.5) + (ratingScore * 0.3) + (popularityScore * 0.2);
 return Math.round(Math.max(0, Math.min(1, finalScore)) * 100);
}

export function calculateBandwidthGB(durationMinutes, quality) {
 const mins = Math.max(0, Number(durationMinutes) || 0);
 let bitrateMbps = 5.0;
 
 const q = String(quality || '1080p').toLowerCase();
 if (q === '480p') bitrateMbps = 1.0;
 else if (q === '720p') bitrateMbps = 2.0;
 else if (q === '1080p') bitrateMbps = 5.0;
 else if (q === '4k' || q === '2160p') bitrateMbps = 15.0;
 
 const totalSeconds = mins * 60;
 const gb = (bitrateMbps * totalSeconds) / 8192;
 return Number(gb.toFixed(2));
}

export function calculateSubscriptionPrice(plan, billingCycle, discountPct) {
 const p = String(plan || 'basic').toLowerCase();
 let monthlyBase = 100;
 
 if (p === 'standard') monthlyBase = 180;
 else if (p === 'premium') monthlyBase = 260;
 else if (p === 'basic') monthlyBase = 100;
 
 const cycle = String(billingCycle || 'monthly').toLowerCase();
 const discount = Math.max(0, Math.min(100, Number(discountPct) || 0));
 
 if (cycle === 'annual') {
 const yearlyBeforeDiscount = monthlyBase * 12;
 const discountAmount = yearlyBeforeDiscount * (discount / 100);
 const finalPrice = yearlyBeforeDiscount - discountAmount;
 return {
 monthlyEquivalent: Number((finalPrice / 12).toFixed(2)),
 totalPrice: Number(finalPrice.toFixed(2)),
 annualSavings: Number(discountAmount.toFixed(2))
 };
 } else {
 const finalPrice = monthlyBase - (monthlyBase * (discount / 100));
 return {
 monthlyEquivalent: Number(finalPrice.toFixed(2)),
 totalPrice: Number(finalPrice.toFixed(2)),
 annualSavings: 0
 };
 }
}

export function calculateWatchProgress(watchedSeconds, totalSeconds) {
 const watched = Math.max(0, Number(watchedSeconds) || 0);
 const total = Math.max(0, Number(totalSeconds) || 0);
 
 if (total === 0) return { percent: 0, remainingSeconds: 0 };
 
 const pct = Math.min(100, (watched / total) * 100);
 const remaining = Math.max(0, total - watched);
 
 return {
 percent: Number(pct.toFixed(1)),
 remainingSeconds: remaining
 };
}
