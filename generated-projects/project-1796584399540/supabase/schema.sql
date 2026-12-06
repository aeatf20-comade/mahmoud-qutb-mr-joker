-- تفعيل الامتدادات المطلوبة
create extension if not exists "uuid-ossp";

-- 1. جدول المرضى (patients)
create table if not exists public.patients (
    id uuid primary key default uuid_generate_v4(),
    full_name text not null,
    phone text unique not null,
    email text,
    date_of_birth date,
    gender text check (gender in ('male', 'female', 'other')),
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 2. جدول الأطباء (doctors)
create table if not exists public.doctors (
    id uuid primary key default uuid_generate_v4(),
    full_name text not null,
    specialty text not null,
    phone text unique not null,
    email text,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 3. جدول المواعيد (appointments)
create table if not exists public.appointments (
    id uuid primary key default uuid_generate_v4(),
    patient_id uuid references public.patients(id) on delete cascade not null,
    doctor_id uuid references public.doctors(id) on delete cascade not null,
    appointment_time timestamp with time zone not null,
    status text check (status in ('pending', 'confirmed', 'completed', 'cancelled')) default 'pending',
    notes text,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- مؤشرات الأداء (Indexes)
create index if not exists idx_patients_phone on public.patients(phone);
create index if not exists idx_appointments_time on public.appointments(appointment_time);
create index if not exists idx_appointments_status on public.appointments(status);

-- تفعيل الأمان RLS
alter table public.patients enable row level security;
alter table public.doctors enable row level security;
alter table public.appointments enable row level security;

-- سياسات الوصول المفتوح للتطوير (Policies)
create policy "Allow all operations on patients" on public.patients for all using (true) with check (true);
create policy "Allow all operations on doctors" on public.doctors for all using (true) with check (true);
create policy "Allow all operations on appointments" on public.appointments for all using (true) with check (true);

-- إدخال 3 صفوف تجريبية واقعية
insert into public.patients (id, full_name, phone, email, date_of_birth, gender) values
('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'أحمد محمود قطب', '+201012345678', 'ahmed@qutb.systems', '1990-05-15', 'male'),
('b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22', 'فاطمة الزهراء', '+201098765432', 'fatima@qutb.systems', '1995-08-20', 'female'),
('c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33', 'محمود خالد', '+201112223344', 'm.khaled@qutb.systems', '1988-12-10', 'male')
on conflict (id) do nothing;

insert into public.doctors (id, full_name, specialty, phone, email) values
('d0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'د. إبراهيم الفقي', 'أمراض الباطنة والقلب', '+201234567890', 'dr.ibrahim@qutb.systems'),
('d0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22', 'د. سارة عبد الله', 'طب الأطفال وتطوير السلوك', '+201298765432', 'dr.sara@qutb.systems'),
('d0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33', 'د. خالد المنشاوي', 'جراحة العظام والمفاصل', '+201211223344', 'dr.khaled@qutb.systems')
on conflict (id) do nothing;

insert into public.appointments (id, patient_id, doctor_id, appointment_time, status, notes) values
('e0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'd0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', now() + interval '1 day', 'confirmed', 'فحص دوري شامل'),
('e0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22', 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22', 'd0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22', now() + interval '2 days', 'pending', 'استشارة أطفال'),
('e0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33', 'c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33', 'd0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33', now() + interval '3 days', 'confirmed', 'آلام في الركبة اليمنى')
on conflict (id) do nothing;