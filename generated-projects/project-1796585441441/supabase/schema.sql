-- نظام عيادة ومركز طبي - Mahmoud Qutb Systems
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- جدول المرضى (Patients)
CREATE TABLE public.patients (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    full_name TEXT NOT NULL,
    phone TEXT UNIQUE NOT NULL,
    email TEXT,
    date_of_birth DATE,
    gender TEXT CHECK (gender IN ('male', 'female')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- جدول المواعيد (Appointments)
CREATE TABLE public.appointments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    patient_id UUID REFERENCES public.patients(id) ON DELETE CASCADE,
    doctor_name TEXT NOT NULL,
    department TEXT NOT NULL,
    appointment_date TIMESTAMP WITH TIME ZONE NOT NULL,
    status TEXT CHECK (status IN ('scheduled', 'completed', 'cancelled')) DEFAULT 'scheduled',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- Indexes للتحسين
CREATE INDEX idx_patients_phone ON public.patients(phone);
CREATE INDEX idx_appointments_date ON public.appointments(appointment_date);

-- تفعيل RLS (Row Level Security)
ALTER TABLE public.patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;

-- سياسات الوصول (Policies)
CREATE POLICY "Enable read access for all users" ON public.patients FOR SELECT USING (true);
CREATE POLICY "Enable insert access for all users" ON public.patients FOR INSERT WITH CHECK (true);

CREATE POLICY "Enable read access for all users" ON public.appointments FOR SELECT USING (true);
CREATE POLICY "Enable insert access for all users" ON public.appointments FOR INSERT WITH CHECK (true);
CREATE POLICY "Enable update access for all users" ON public.appointments FOR UPDATE USING (true);

-- إدخال 3 صفوف تجريبية واقعية
INSERT INTO public.patients (full_name, phone, email, date_of_birth, gender) VALUES
('أحمد محمد علي', '+966501234567', 'ahmed@example.com', '1990-05-12', 'male'),
('فاطمة خالد حسن', '+966507654321', 'fatima@example.com', '1985-08-20', 'female'),
('محمود قطب', '+966509998877', 'mahmoud@mq-systems.com', '1992-01-01', 'male');

INSERT INTO public.appointments (patient_id, doctor_name, department, appointment_date, status) VALUES
((SELECT id FROM public.patients WHERE phone = '+966501234567'), 'د. سارة أحمد', 'البطنة والمعدة', NOW() + INTERVAL '1 day', 'scheduled'),
((SELECT id FROM public.patients WHERE phone = '+966507654321'), 'د. رامي العبدالله', 'الأسنان', NOW() + INTERVAL '2 days', 'scheduled'),
((SELECT id FROM public.patients WHERE phone = '+966509998877'), 'د. خالد المنصور', 'العظام', NOW() - INTERVAL '1 day', 'completed');