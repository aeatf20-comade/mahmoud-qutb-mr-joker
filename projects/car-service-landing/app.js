document.addEventListener('DOMContentLoaded', () => {
    const bookingForm = document.getElementById('bookingForm');
    const bookingAlert = document.getElementById('bookingAlert');

    if (bookingForm) {
        bookingForm.addEventListener('submit', (e) => {
            e.preventDefault();
            
            const clientName = document.getElementById('clientName').value.trim();
            const clientPhone = document.getElementById('clientPhone').value.trim();
            const carType = document.getElementById('carType').value.trim();
            const serviceType = document.getElementById('serviceType').value;

            if (!clientName || !clientPhone || !carType) {
                showAlert('يرجى تعبئة جميع الحقول المطلوبة.', 'error');
                return;
            }

            // محاكاة إرسال البيانات ومعالجة الحجز بنجاح
            setTimeout(() => {
                showAlert(`تم استلام طلبك بنجاح يا ${clientName}! سيتواصل معك الفني خلال دقائق.`, 'success');
                bookingForm.reset();
            }, 500);
        });
    }

    function showAlert(message, type) {
        bookingAlert.textContent = message;
        bookingAlert.classList.remove('hidden');
        
        if (type === 'error') {
            bookingAlert.style.borderColor = '#ef4444';
            bookingAlert.style.color = '#ef4444';
            bookingAlert.style.background = 'rgba(239, 68, 68, 0.1)';
        } else {
            bookingAlert.style.borderColor = 'var(--accent-primary)';
            bookingAlert.style.color = 'var(--accent-primary)';
            bookingAlert.style.background = 'rgba(34, 211, 238, 0.1)';
        }
    }
});