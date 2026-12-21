document.addEventListener('DOMContentLoaded', () => {
    // إدارة الحالة (State Management)
    const state = {
        fixedCosts: [
            { id: 1, name: 'إيجار المكتب / المنصة', amount: 3000 },
            { id: 2, name: 'اشتراكات برمجية واستضافة', amount: 500 }
        ],
        variableCosts: [
            { id: 1, name: 'رسوم بوابة الدفع (لكل مشروع)', amount: 150 },
            { id: 2, name: 'تكلفة المواد أو المستلزمات', amount: 300 }
        ],
        services: [
            { id: 1, name: 'باقة تطوير موقع تعريفي', hours: 25, hourlyRate: 150, directCosts: 200, desiredMargin: 40 }
        ]
    };

    // عناصر الواجهة
    const fixedCostsList = document.getElementById('fixed-costs-list');
    const variableCostsList = document.getElementById('variable-costs-list');
    const servicesListElem = document.getElementById('services-list');
    const pricingResultsElem = document.getElementById('pricing-results');
    const breakEvenUnitsElem = document.getElementById('break-even-units');
    const breakEvenRevenueElem = document.getElementById('break-even-revenue');
    const quoteOutput = document.getElementById('quote-output');

    // أزرار الإضافة
    const addFixedCostBtn = document.getElementById('add-fixed-cost');
    const addVariableCostBtn = document.getElementById('add-variable-cost');
    const addServiceBtn = document.getElementById('add-service');
    const calcBtn = document.getElementById('calc-btn');
    const exportTxtBtn = document.getElementById('export-txt');
    const printBtn = document.getElementById('print-btn');

    // دوال الحسابات الرياضية الأساسية (قابلة للاستيراد للاختبارات)
    window.AppCalculations = {
        calculateTotalFixedCosts: (fixedCosts) => {
            return fixedCosts.reduce((sum, item) => sum + Number(item.amount || 0), 0);
        },

        calculateServicePrice: (service, totalFixedCosts, totalVariableCostsUnit) => {
            const laborCost = Number(service.hours || 0) * Number(service.hourlyRate || 0);
            const direct = Number(service.directCosts || 0);
            const baseCost = laborCost + direct + totalVariableCostsUnit;
            const margin = Number(service.desiredMargin || 0) / 100;
            
            // السعر = التكلفة الأساسية / (1 - نسبة هامش الربح المستهدف)
            // إذا كان الهامش 0 أو غير صالح، نعتمد التكلفة أو هامش بسيط
            let finalPrice = 0;
            if (margin >= 1) {
                finalPrice = baseCost * 2; // حماية ضد القسمة على صفر أو القيم السالبة
            } else if (margin > 0) {
                finalPrice = baseCost / (1 - margin);
            } else {
                finalPrice = baseCost;
            }

            const profit = finalPrice - baseCost;
            const actualMargin = finalPrice > 0 ? (profit / finalPrice) * 100 : 0;

            return {
                baseCost,
                finalPrice: Math.round(finalPrice * 100) / 100,
                profit: Math.round(profit * 100) / 100,
                actualMargin: Math.round(actualMargin * 100) / 100
            };
        },

        calculateBreakEven: (totalFixedCosts, averagePrice, averageVariableCost) => {
            const contributionMargin = averagePrice - averageVariableCost;
            if (contributionMargin <= 0) {
                return { units: Infinity, revenue: Infinity };
            }
            const units = Math.ceil(totalFixedCosts / contributionMargin);
            const revenue = units * averagePrice;
            return {
                units,
                revenue: Math.round(revenue * 100) / 100
            };
        }
    };

    // دوال العرض والتحديث
    function render() {
        renderFixedCosts();
        renderVariableCosts();
        renderServices();
        runCalculations();
    }

    function renderFixedCosts() {
        fixedCostsList.innerHTML = '';
        state.fixedCosts.forEach((item, index) => {
            const row = document.createElement('div');
            row.className = 'item-row';
            row.innerHTML = `
                <input type="text" value="${item.name}" data-index="${index}" data-type="fixed" data-field="name">
                <input type="number" value="${item.amount}" data-index="${index}" data-type="fixed" data-field="amount">
                <button class="btn-danger" data-index="${index}" data-type="fixed-delete">حذف</button>
            `;
            fixedCostsList.appendChild(row);
        });
    }

    function renderVariableCosts() {
        variableCostsList.innerHTML = '';
        state.variableCosts.forEach((item, index) => {
            const row = document.createElement('div');
            row.className = 'item-row';
            row.innerHTML = `
                <input type="text" value="${item.name}" data-index="${index}" data-type="variable" data-field="name">
                <input type="number" value="${item.amount}" data-index="${index}" data-type="variable" data-field="amount">
                <button class="btn-danger" data-index="${index}" data-type="variable-delete">حذف</button>
            `;
            variableCostsList.appendChild(row);
        });
    }

    function renderServices() {
        servicesListElem.innerHTML = '';
        state.services.forEach((item, index) => {
            const card = document.createElement('div');
            card.className = 'service-card';
            card.innerHTML = `
                <h3>خدمة رقم ${index + 1}</h3>
                <div class="form-group">
                    <label>اسم الخدمة / الباقة:</label>
                    <input type="text" value="${item.name}" data-index="${index}" data-type="service" data-field="name">
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label>عدد الساعات المقدرة:</label>
                        <input type="number" value="${item.hours}" data-index="${index}" data-type="service" data-field="hours">
                    </div>
                    <div class="form-group">
                        <label>تكلفة ساعة العمل (ريال):</label>
                        <input type="number" value="${item.hourlyRate}" data-index="${index}" data-type="service" data-field="hourlyRate">
                    </div>
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label>تكاليف مباشرة أخرى:</label>
                        <input type="number" value="${item.directCosts}" data-index="${index}" data-type="service" data-field="directCosts">
                    </div>
                    <div class="form-group">
                        <label>هامش الربح المستهدف (%):</label>
                        <input type="number" value="${item.desiredMargin}" data-index="${index}" data-type="service" data-field="desiredMargin">
                    </div>
                </div>
                <button class="btn-danger" data-index="${index}" data-type="service-delete" style="margin-top:10px;">حذف الخدمة</button>
            `;
            servicesListElem.appendChild(card);
        });
    }

    function runCalculations() {
        const totalFixed = window.AppCalculations.calculateTotalFixedCosts(state.fixedCosts);
        const totalVarUnit = state.variableCosts.reduce((sum, item) => sum + Number(item.amount || 0), 0);

        pricingResultsElem.innerHTML = '';
        let totalPriceAll = 0;
        let totalVarAll = 0;

        state.services.forEach((service) => {
            const res = window.AppCalculations.calculateServicePrice(service, totalFixed, totalVarUnit);
            totalPriceAll += res.finalPrice;
            totalVarAll += (Number(service.hours || 0) * Number(service.hourlyRate || 0) + Number(service.directCosts || 0) + totalVarUnit);

            const card = document.createElement('div');
            card.className = 'result-card';
            card.innerHTML = `
                <h4>${service.name || 'خدمة بدون اسم'}</h4>
                <p><strong>التكلفة الإجمالية:</strong> ${res.baseCost.toLocaleString()} ريال</p>
                <p><strong>السعر المقترح للبيع:</strong> <span style="color:var(--primary); font-size:1.2rem;">${res.finalPrice.toLocaleString()} ريال</span></p>
                <p><strong>الربح المتوقع:</strong> ${res.profit.toLocaleString()} ريال (${res.actualMargin}%)</p>
            `;
            pricingResultsElem.appendChild(card);
        });

        // حساب نقطة التعادل بناءً على المتوسطات أو أول خدمة كنموذج
        const avgPrice = state.services.length > 0 ? totalPriceAll / state.services.length : 0;
        const avgVar = state.services.length > 0 ? totalVarAll / state.services.length : totalVarUnit;
        
        const breakEven = window.AppCalculations.calculateBreakEven(totalFixed, avgPrice, avgVar);

        if (breakEven.units === Infinity) {
            breakEvenUnitsElem.textContent = 'غير محدد (السعر أقل من التكلفة المتغيرة)';
            breakEvenRevenueElem.textContent = 'غير محدد';
        } else {
            breakEvenUnitsElem.textContent = `${breakEven.units} مشروع / وحدة`;
            breakEvenRevenueElem.textContent = `${breakEven.revenue.toLocaleString()} ريال`;
        }

        generateQuoteText(totalFixed, totalVarUnit);
    }

    function generateQuoteText(totalFixed, totalVarUnit) {
        let text = `========================================\n`;
        text += `          عرض سعر وتقييم الخدمات          \n`;
        text += `========================================\n\n`;
        text += `إجمالي التكاليف الثابتة الشهرية: ${totalFixed.toLocaleString()} ريال\n`;
        text += `إجمالي التكاليف المتغيرة لكل وحدة: ${totalVarUnit.toLocaleString()} ريال\n\n`;
        text += `تفاصيل تسعير الخدمات:\n`;
        text += `----------------------------------------\n`;

        state.services.forEach((service, index) => {
            const res = window.AppCalculations.calculateServicePrice(service, totalFixed, totalVarUnit);
            text += `${index + 1}. ${service.name}\n`;
            text += `   - السعر المقترح: ${res.finalPrice.toLocaleString()} ريال\n`;
            text += `   - الربح المتوقع: ${res.profit.toLocaleString()} ريال (${res.actualMargin}%)\n\n`;
        });

        text += `========================================\n`;
        text += `تمت الجدولة عبر أداة تسعير الخدمات الذكية.\n`;
        quoteOutput.value = text;
    }

    // إدارة الأحداث (Event Listeners)
    document.addEventListener('input', (e) => {
        const target = e.target;
        const index = target.dataset.index;
        const type = target.dataset.type;
        const field = target.dataset.field;

        if (index === undefined || !type || !field) return;

        if (type === 'fixed') {
            state.fixedCosts[index][field] = field === 'amount' ? Number(target.value) : target.value;
        } else if (type === 'variable') {
            state.variableCosts[index][field] = field === 'amount' ? Number(target.value) : target.value;
        } else if (type === 'service') {
            state.services[index][field] = ['hours', 'hourlyRate', 'directCosts', 'desiredMargin'].includes(field) ? Number(target.value) : target.value;
        }

        runCalculations();
    });

    document.addEventListener('click', (e) => {
        const target = e.target;
        const index = target.dataset.index;
        const type = target.dataset.type;

        if (!type) return;

        if (type === 'fixed-delete') {
            state.fixedCosts.splice(index, 1);
            render();
        } else if (type === 'variable-delete') {
            state.variableCosts.splice(index, 1);
            render();
        } else if (type === 'service-delete') {
            state.services.splice(index, 1);
            render();
        }
    });

    addFixedCostBtn.addEventListener('click', () => {
        state.fixedCosts.push({ id: Date.now(), name: 'بند ثابت جديد', amount: 500 });
        render();
    });

    addVariableCostBtn.addEventListener('click', () => {
        state.variableCosts.push({ id: Date.now(), name: 'بند متغير جديد', amount: 50 });
        render();
    });

    addServiceBtn.addEventListener('click', () => {
        state.services.push({ id: Date.now(), name: 'خدمة جديدة', hours: 10, hourlyRate: 100, directCosts: 50, desiredMargin: 30 });
        render();
    });

    calcBtn.addEventListener('click', () => {
        runCalculations();
        alert('تم تحديث الحسابات وتحليل نقطة التعادل وعرض السعر بنجاح.');
    });

    exportTxtBtn.addEventListener('click', () => {
        const blob = new Blob([quoteOutput.value], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'quote-and-pricing.txt';
        a.click();
        URL.revokeObjectURL(url);
    });

    printBtn.addEventListener('click', () => {
        window.print();
    });

    // التشغيل الأولي
    render();
});