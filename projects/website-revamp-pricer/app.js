import {
  REVAMP_TIERS,
  ADDONS_CATALOG,
  calculateRevampPrice,
  formatCurrency,
  USD_TO_EGP_RATE
} from './equations.js';

document.addEventListener('DOMContentLoaded', () => {
  initTiersCards();
  initAddonsCheckboxes();
  initServicesTable();
  initCalculator();
});

function initTiersCards() {
  const container = document.getElementById('tiersSection');
  if (!container) return;

  container.innerHTML = Object.entries(REVAMP_TIERS).map(([key, tier]) => {
    const egpMin = formatCurrency(tier.baseUSD * USD_TO_EGP_RATE, 'EGP');
    const isFeatured = key === 'standard';
    return `
      <div class="tier-card ${isFeatured ? 'featured' : ''}">
        ${isFeatured ? '<span class="badge-top">الأكثر طلباً</span>' : ''}
        <div>
          <h3>${tier.name}</h3>
          <p style="font-size: 0.85rem; color: #94a3b8;">${tier.description}</p>
          <div class="price">$${tier.baseUSD} <span>(~${egpMin})</span></div>
          <ul>
            <li><i class="fa-solid fa-check"></i> مدة التسليم التقديرية: <strong>${tier.estimatedDays} أيام</strong></li>
            <li><i class="fa-solid fa-check"></i> مناسب لعدد: <strong>1 - ${tier.includedPages} صفحات</strong></li>
            <li><i class="fa-solid fa-check"></i> ضمان وخدمة ما بعد التسليم</li>
          </ul>
        </div>
      </div>
    `;
  }).join('');
}

function initAddonsCheckboxes() {
  const container = document.getElementById('addonsContainer');
  if (!container) return;

  container.innerHTML = Object.entries(ADDONS_CATALOG).map(([key, addon]) => `
    <label class="addon-item">
      <input type="checkbox" name="addons" value="${key}" id="addon_${key}">
      <div class="addon-info" style="width: 100%;">
        <div style="display:flex; justify-shadow: space-between; justify-content: space-between;">
          <strong>${addon.name}</strong>
          <span class="price-tag">+$${addon.priceUSD}</span>
        </div>
        <p>${addon.description} (+${addon.days} يوم)</p>
      </div>
    </label>
  `).join('');
}

function initServicesTable() {
  const tbody = document.getElementById('servicesTableBody');
  if (!tbody) return;

  let rowsHTML = '';
  // Base Tiers
  Object.values(REVAMP_TIERS).forEach(tier => {
    rowsHTML += `
      <tr>
        <td><strong>${tier.name}</strong></td>
        <td>${tier.description}</td>
        <td style="color: #34d399; font-weight: 600;">$${tier.baseUSD}</td>
        <td>${formatCurrency(tier.baseUSD * USD_TO_EGP_RATE, 'EGP')}</td>
        <td>${tier.estimatedDays} أيام</td>
      </tr>
    `;
  });

  // Addons
  Object.values(ADDONS_CATALOG).forEach(addon => {
    rowsHTML += `
      <tr style="background: rgba(255,255,255,0.01);">
        <td><i class="fa-solid fa-plus" style="color: #60a5fa; margin-left: 5px;"></i> ${addon.name}</td>
        <td>${addon.description}</td>
        <td style="color: #34d399;">+$${addon.priceUSD}</td>
        <td>+${formatCurrency(addon.priceUSD * USD_TO_EGP_RATE, 'EGP')}</td>
        <td>+${addon.days} يوم</td>
      </tr>
    `;
  });

  tbody.innerHTML = rowsHTML;
}

function initCalculator() {
  const inputs = [
    document.getElementById('baseTier'),
    document.getElementById('pageCount'),
    document.getElementById('urgency'),
    document.getElementById('techStack')
  ];

  inputs.forEach(input => {
    if (input) {
      input.addEventListener('change', calculateAndUpdate);
      input.addEventListener('input', calculateAndUpdate);
    }
  });

  const addonsContainer = document.getElementById('addonsContainer');
  if (addonsContainer) {
    addonsContainer.addEventListener('change', calculateAndUpdate);
  }

  // Initial calculation
  calculateAndUpdate();
}

function calculateAndUpdate() {
  const baseTier = document.getElementById('baseTier')?.value || 'standard';
  const pageCount = parseInt(document.getElementById('pageCount')?.value || '5', 10);
  const urgency = document.getElementById('urgency')?.value || 'normal';
  const techStack = document.getElementById('techStack')?.value || 'wordpress';

  const selectedAddons = Array.from(document.querySelectorAll('input[name="addons"]:checked'))
    .map(cb => cb.value);

  const result = calculateRevampPrice({
    baseTier,
    pageCount,
    addons: selectedAddons,
    urgency,
    techStack
  });

  document.getElementById('totalPriceUSD').textContent = `$${result.totalUSD}`;
  document.getElementById('totalPriceEGP').textContent = formatCurrency(result.totalEGP, 'EGP');
  
  document.getElementById('breakdownBase').textContent = `$${result.breakdown.baseUSD}`;
  document.getElementById('breakdownPages').textContent = `$${result.breakdown.extraPagesCostUSD}`;
  document.getElementById('breakdownAddons').textContent = `$${result.breakdown.addonsCostUSD}`;
  document.getElementById('breakdownMultipliers').textContent = `x${result.breakdown.urgencyMultiplier} (سرعة) / x${result.breakdown.techMultiplier} (تقنية)`;
  document.getElementById('breakdownDays').textContent = `${result.estimatedDays} يوماً`;
}
