-- نظام التحكم المركزي المتكامل - شركة أعمال متكاملة (Mahmoud Qutb Systems)

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- جدول العملاء والتكامل مع منصات التواصل (CRM Leads & Social Integration)
CREATE TABLE IF NOT EXISTS crm_leads (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255),
    phone VARCHAR(50),
    social_platform VARCHAR(50) DEFAULT 'facebook', -- facebook, instagram, linkedin, website
    social_id VARCHAR(255), -- معرف المستخدم على المنصة
    status VARCHAR(50) DEFAULT 'new', -- new, contacted, qualified, converted, closed
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- جدول المشاريع وأنظمة البناء الفوري (Instant Projects)
CREATE TABLE IF NOT EXISTS projects (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(255) NOT NULL,
    client_id UUID REFERENCES crm_leads(id) ON DELETE SET NULL,
    template_type VARCHAR(100) DEFAULT 'landing_page',
    config JSONB DEFAULT '{}',
    status VARCHAR(50) DEFAULT 'building', -- building, live, suspended
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- جدول سجلات الأمان والتغييرات (Safety Guardrails & Snapshots)
CREATE TABLE IF NOT EXISTS system_snapshots (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    action_type VARCHAR(100) NOT NULL,
    description TEXT,
    payload JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- مؤشرات الأداء (Indexes)
CREATE INDEX IF NOT EXISTS idx_crm_leads_status ON crm_leads(status);
CREATE INDEX IF NOT EXISTS idx_crm_leads_social ON crm_leads(social_platform, social_id);
CREATE INDEX IF NOT EXISTS idx_projects_client ON projects(client_id);
CREATE INDEX IF NOT EXISTS idx_system_snapshots_created ON system_snapshots(created_at);

-- تفعيل سياسات الأمان RLS
ALTER TABLE crm_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_snapshots ENABLE ROW LEVEL SECURITY;

-- سياسات الوصول الشاملة للبيئة السحابية
CREATE POLICY "Allow all access to crm_leads" ON crm_leads FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access to projects" ON projects FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access to system_snapshots" ON system_snapshots FOR ALL USING (true) WITH CHECK (true);

-- إدخال 3 صفوف تجريبية واقعية
INSERT INTO crm_leads (name, email, phone, social_platform, social_id, status, notes) VALUES
('أحمد الشريف', 'ahmed@shereef-corp.com', '+966501112233', 'facebook', 'fb_10029384', 'new', 'مهتم بنظام إدارة علاقات العملاء والربط المباشر مع فيسبوك'),
('سارة عبد الله', 'sara.a@innovate.net', '+966554443322', 'instagram', 'ig_5544321', 'qualified', 'طلبت معاينة حية لواجهة المستخدم التفاعلية وتصميم لاندينج'),
('محمد القحطاني', 'm.qahtani@future-biz.sa', '+966567778899', 'website', 'web_998877', 'converted', 'تم إطلاق مشروع المنصة المتكاملة عبر محرك البناء الفوري');

INSERT INTO projects (title, client_id, template_type, config, status) 
SELECT 'منصة التسويق الرقمي لشركة الشريف', id, 'landing_page', '{"theme": "cyber-tech", "font": "Cairo", "live_sandbox": true}', 'live'
FROM crm_leads WHERE name = 'أحمد الشريف' LIMIT 1;