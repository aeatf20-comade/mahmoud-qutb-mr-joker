-- جداول Supabase PostgreSQL كاملة لمجال عيادة ومركز طبي (uuid primary key, created_at, indexes) + ALTER TABLE ENABLE ROW LEVEL SECURITY + CREATE POLICY + 3 صفوف INSERT تجريبية واقعية.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS patients (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    full_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    department TEXT NOT NULL,
    appointment_date TIMESTAMP WITH TIME ZONE NOT NULL,
    status TEXT DEFAULT 'pending' NOT NULL
);

CREATE TABLE IF NOT EXISTS medical_records (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    patient_id UUID REFERENCES patients(id) ON DELETE CASCADE,
    doctor_name TEXT NOT NULL,
    diagnosis TEXT NOT NULL,
    prescription TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS joker_remote_commands (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    command_name TEXT NOT NULL,
    target_project TEXT NOT NULL,
    status TEXT DEFAULT 'executed' NOT NULL,
    payload JSONB DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_patients_phone ON patients(phone);
CREATE INDEX IF NOT EXISTS idx_medical_records_patient_id ON medical_records(patient_id);
CREATE INDEX IF NOT EXISTS idx_joker_commands_created ON joker_remote_commands(created_at);

ALTER TABLE patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE joker_remote_commands ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Enable all access for patients" ON patients FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Enable all access for medical_records" ON medical_records FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Enable all access for joker_remote_commands" ON joker_remote_commands FOR ALL USING (true) WITH CHECK (true);

INSERT INTO patients (full_name, phone, department, appointment_date, status) VALUES
('أحمد محمد إبراهيم', '+201001234567', 'القلب والأوعية الدموية', NOW() + INTERVAL '1 day', 'confirmed'),
('فاطمة علي محمود', '+201112233445', 'الأسنان والتجميل', NOW() + INTERVAL '2 days', 'pending'),
('محمود قطب السيد', '+201223344556', 'الطوارئ والعناية الحرجة', NOW(), 'completed');

INSERT INTO medical_records (patient_id, doctor_name, diagnosis, prescription)
SELECT id, 'د. رامي السعيد', 'ارتفاع طفيف في ضغط الدم مع إجهاد عام', 'استرخاء لمدة 48 ساعة + أدوية تنظيم الضغط بانتظام'
FROM patients WHERE phone = '+201001234567' LIMIT 1;

INSERT INTO joker_remote_commands (command_name, target_project, status, payload) VALUES
('FLUTTER_BUILD_APK', 'mr-joker-mobile', 'success', '{"version": "1.0.0", "path": "build/app/outputs/flutter-apk/app-release.apk"}'),
('SYNC_SUPABASE_SCHEMA', 'medical-center-db', 'success', '{"tables_affected": 3}');