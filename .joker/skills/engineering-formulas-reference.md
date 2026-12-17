# Engineering & Financial Formulas Reference

## Purpose
Comprehensive engineering, electronics, software estimation, CRM, ERP, SaaS, Real Estate, and E-Commerce equations reference for Mr. Joker.

## When to Use
Invoke with `@engineering-formulas-reference` or when solving multi-variable business, electronics, hardware (ESP32/PLC/SMPS), or software estimation problems.

## CRM & Sales Equations
- **Conversion Rate:** `(Closed Deals / Total Leads) * 100%`
- **Average Deal Value:** `Total Revenue / Total Deals`
- **Sales Cycle Length:** `Sum of Days to Close / Number of Deals`
- **Customer Lifetime Value (CLV):** `Avg Purchase Value * Purchase Frequency * Avg Customer Lifespan`
- **Customer Acquisition Cost (CAC):** `Total Sales & Marketing Spend / New Customers`
- **CAC Payback Period:** `CAC / (ARPU * Gross Margin %)`
- **Healthy Benchmark:** `CLV : CAC >= 3 : 1`

## ERP, Accounting & E-Commerce Equations
- **Gross Margin:** `((Revenue - COGS) / Revenue) * 100%`
- **Net Margin:** `(Net Profit / Revenue) * 100%`
- **Break-Even Point (Units):** `Fixed Costs / (Unit Selling Price - Unit Variable Cost)`
- **Inventory Turnover:** `COGS / Average Inventory Value`
- **Days Sales of Inventory (DSI):** `365 / Inventory Turnover`
- **Quick Ratio:** `(Current Assets - Inventory) / Current Liabilities`
- **AOV:** `Total Revenue / Total Orders`
- **ROAS:** `Ad Revenue / Ad Spend`
- **Cart Abandonment Rate:** `(1 - Checkout Completion Rate) * 100%`

## SaaS & Real Estate Equations
- **MRR:** `Active Subscribers * Average Monthly Subscription`
- **ARR:** `MRR * 12`
- **Churn Rate:** `(Lost Customers in Period / Customers at Start) * 100%`
- **Net Revenue Retention (NRR):** `((Ending MRR - Churned MRR + Expansion MRR) / Starting MRR) * 100%`
- **Real Estate ROI:** `(Annual Net Rental Profit / Total Investment Cost) * 100%`
- **Cap Rate:** `(Annual NOI / Property Value) * 100%`

## Software Engineering, AI & Electronics Equations
- **Feature Effort Estimate:** `Features Count * Avg Hours per Feature * Complexity Factor (1.2 medium, 1.5 high)`
- **Amdahl's Law:** `Speedup = 1 / ((1 - P) + P / N)`
- **Ohm's Law & Power:** `V = I * R`, `P = V * I = I^2 * R = V^2 / R`
- **RC Time Constant:** `tau = R * C` (seconds)
- **LC Resonance Frequency:** `f = 1 / (2 * pi * sqrt(L * C))`
- **Voltage Divider:** `Vout = Vin * R2 / (R1 + R2)`
- **Converter Efficiency:** `eta = (Pout / Pin) * 100%`
- **Battery Runtime:** `Capacity (Ah) / Load Current (A)`
- **ML Classification Metrics:** `Precision = TP / (TP + FP)`, `Recall = TP / (TP + FN)`, `F1 = 2 * (Precision * Recall) / (Precision + Recall)`

## Project Execution Equations (Deterministic Math)
- **PERT Expected Time (`calcPertTime`):** `Expected = (O + 4M + P) / 6`, `StdDev = (P - O) / 6`, `FinalWithBuffer = Expected * (1 + bufferPct)` (default `bufferPct = 0.20`).
- **Project Pricing & Margin (`calcProjectPricing`):** `ActualCost = (Hours * HourlyRate) + ToolsCost`, `SuggestedPrice = ActualCost / (1 - TargetMargin)` (default `TargetMargin = 0.35`), `NetProfit = SuggestedPrice - ActualCost`.
- **Earned Value Management (`calcProjectEVM`):**
  - `SPI = EV / PV` (`> 1.02` سابق الجدول, `< 0.98` متأخر عن الجدول, else ملتزم بالجدول)
  - `CPI = EV / AC` (`> 1.02` داخل الميزانية, `< 0.98` تجاوز الميزانية, else ضمن الميزانية)
  - `EAC = BAC / CPI` (Estimated Cost at Completion)
  - `SV = EV - PV`, `CV = EV - AC`

## Self-Evolution & System Health Equations (Mr. Joker Autonomous Loop)
- **Code Health Score (`calcCodeHealthScore`):** `Score = (npmTestWeight * 40) + (verifyPhase1Weight * 35) + ((syntaxPassed / syntaxTotal) * 25)` (0–100%, Healthy >= 90%).
- **Technical Debt Index (`calcTechDebtIndex`):** `DebtIndex = (LargeCoreFilesCount / TotalCoreFilesCount) * 100%` (flags core `.js/.html` files exceeding threshold KB for surgical refactor).
- **Execution Efficiency (`calcExecutionEfficiency`):** `Efficiency = (SuccessfulRuns / TotalRuns) * 100%` (measured from `.joker` / `uploads/self-upgrade-history.json` execution history).
- **Upgrade Priority (`calcUpgradePriority`):** `Priority = (Impact * Safety) / max(Effort, 0.5)` (ranks self-evolution upgrades so highest impact & safest tasks execute first under Zero-Trust guardrails).

## Custom Learned Formulas & Prompts (Added by Mahmoud Qutb)
- **Custom Owner Rule (2026-12-17 20:07):** `هامش الربح المستهدف للمشاريع = 40%`
