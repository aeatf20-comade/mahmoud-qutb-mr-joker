
    // 💼 استلام صفقة من مركز قيادة مستر جوكر: تعبئة نموذج عميل جديد دون خلط ملفات المشروع بالـ CRM
    document.addEventListener("DOMContentLoaded", function () {
      try {
        var raw = localStorage.getItem("mq_crm_pending_deal");
        if (!raw) return;
        var deal = JSON.parse(raw);
        localStorage.removeItem("mq_crm_pending_deal");
        if (typeof openAddLeadModal === "function") openAddLeadModal();
        var desc = document.getElementById("newLeadDesc");
        if (desc) desc.value = "صفقة مسجلة من مركز قيادة مستر جوكر:\nالمشروع: " + (deal.name || "") + "\nرابط الديمو: " + (deal.demoUrl || "") + "\nالتسعير المقترح: " + (deal.price || "") + "\n";
        if (typeof showToast === "function") showToast("💼 اتستلمت الصفقة من مركز القيادة — كمّل بيانات العميل واضغط حفظ");
      } catch (_) {}
    });
  