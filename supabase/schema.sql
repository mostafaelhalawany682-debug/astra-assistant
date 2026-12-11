-- Astra — مخطط Supabase: حسابات، دعوات خادمية (10 لكل مستخدم)، ذاكرة،
-- موافقات، سجل نشاط، حد معدل دائم، سجل استخدام.
-- التشغيل: الصق الملف كله في Supabase ← SQL Editor ← Run (مرة واحدة).
-- لا أسرار هنا. مفتاح service_role يتحط في متغيرات بيئة Vercel بس،
-- ولا يصل للمتصفح أبداً؛ المتصفح يستخدم anon key مع RLS تحت.

create extension if not exists pgcrypto;

-- ملف المستخدم: وجوده يعني دعوة مستبدلة خادمياً.
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- رابط دعوة شخصي واحد لكل مستخدم، بحد 10 استخدامات يفرضه الخادم.
-- صف owner_id فيه null = كود إقلاع لصاحب المشروع (استخدام واحد).
create table if not exists public.invites (
  code text primary key,
  owner_id uuid unique references auth.users(id) on delete cascade,
  max_uses int not null default 10 check (max_uses between 1 and 10),
  uses int not null default 0 check (uses >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.invite_redemptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code text not null references public.invites(code),
  redeemed_at timestamptz not null default now()
);

-- ذاكرة المستخدم بإذنه: تعمل من أي جهاز بعد تسجيل الدخول.
create table if not exists public.memory (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default false,
  name text check (char_length(name) <= 120),
  job text check (char_length(job) <= 160),
  preferences text check (char_length(preferences) <= 600),
  updated_at timestamptz not null default now()
);

-- مركز الموافقات: طلب لكل تنفيذ خارجي، بقرار صريح من صاحبه.
create table if not exists public.approvals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  tool_id text not null,
  summary text not null check (char_length(summary) <= 500),
  fingerprint text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  requested_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists approvals_user_status on public.approvals(user_id, status);

-- سجل نشاط يراجعه المستخدم: موافقات وتنفيذات، بلا محتوى رسائل.
create table if not exists public.activity_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null,
  tool_id text,
  summary text check (char_length(summary) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists activity_user_time on public.activity_log(user_id, created_at desc);

-- سجل استخدام الخادم: مزود ومهارة فقط، بلا أي محتوى.
create table if not exists public.usage_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  provider text,
  skill_id text,
  task_id text,
  ok boolean not null default true,
  created_at timestamptz not null default now()
);

-- حد معدل دائم: نافذة منزلقة بسيطة لكل مفتاح (مستخدم أو عنوان).
create table if not exists public.rate_limit_hits (
  key text not null,
  hit_at timestamptz not null default now()
);
create index if not exists rate_limit_key_time on public.rate_limit_hits(key, hit_at desc);

-- ---------- RLS: كل مستخدم يرى بياناته بس ----------
alter table public.profiles enable row level security;
alter table public.invites enable row level security;
alter table public.invite_redemptions enable row level security;
alter table public.memory enable row level security;
alter table public.approvals enable row level security;
alter table public.activity_log enable row level security;
alter table public.usage_log enable row level security;
alter table public.rate_limit_hits enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles
  for select using (auth.uid() = user_id);

drop policy if exists "own invite" on public.invites;
create policy "own invite" on public.invites
  for select using (auth.uid() = owner_id);

drop policy if exists "own redemption" on public.invite_redemptions;
create policy "own redemption" on public.invite_redemptions
  for select using (auth.uid() = user_id);

drop policy if exists "own memory" on public.memory;
create policy "own memory" on public.memory
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own approvals" on public.approvals;
create policy "own approvals" on public.approvals
  for select using (auth.uid() = user_id);

drop policy if exists "own activity" on public.activity_log;
create policy "own activity" on public.activity_log
  for select using (auth.uid() = user_id);
-- usage_log وrate_limit_hits: لا سياسات للمستخدمين؛ الخادم بمفتاح الخدمة بس.

-- ---------- دوال خادمية ----------
-- استبدال دعوة ذرّياً: فحص الحد والعدّ عند الداعي، إنشاء ملف،
-- وإنشاء رابط دعوة المستخدم الجديد (10) في نفس العملية.
create or replace function public.redeem_invite(p_code text, p_display_name text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_invite public.invites%rowtype;
  v_own_code text;
begin
  if v_user is null then
    return jsonb_build_object('ok', false, 'error', 'auth_required');
  end if;
  if exists (select 1 from public.profiles where user_id = v_user) then
    return jsonb_build_object('ok', false, 'error', 'already_registered');
  end if;
  select * into v_invite from public.invites where code = p_code for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'invite_invalid');
  end if;
  if v_invite.owner_id = v_user then
    return jsonb_build_object('ok', false, 'error', 'invite_own');
  end if;
  if v_invite.uses >= v_invite.max_uses then
    return jsonb_build_object('ok', false, 'error', 'invite_exhausted');
  end if;
  update public.invites set uses = uses + 1 where code = p_code;
  insert into public.profiles (user_id, display_name, invited_by)
    values (v_user, nullif(left(coalesce(p_display_name, ''), 120), ''), v_invite.owner_id);
  insert into public.invite_redemptions (user_id, code) values (v_user, p_code);
  v_own_code := encode(gen_random_bytes(6), 'hex');
  insert into public.invites (code, owner_id, max_uses) values (v_own_code, v_user, 10);
  return jsonb_build_object('ok', true, 'invite_code', v_own_code, 'invite_limit', 10);
end;
$$;
revoke all on function public.redeem_invite(text, text) from public;
grant execute on function public.redeem_invite(text, text) to authenticated;

-- حالة دعواتي خادمياً: الكود والمستخدم/المتبقي من 10.
create or replace function public.my_invite_stats()
returns jsonb
language sql
security definer
set search_path = public
as $$
  select case
    when auth.uid() is null then jsonb_build_object('ok', false, 'error', 'auth_required')
    when i.code is null then jsonb_build_object('ok', false, 'error', 'invite_required')
    else jsonb_build_object('ok', true, 'code', i.code, 'used', i.uses,
                            'limit', i.max_uses, 'remaining', i.max_uses - i.uses)
  end
  from (select 1) s
  left join public.invites i on i.owner_id = auth.uid();
$$;
revoke all on function public.my_invite_stats() from public;
grant execute on function public.my_invite_stats() to authenticated;

-- فحص ملف مستخدم لخادم Astra (مفتاح الخدمة بس).
create or replace function public.astra_has_profile(p_user_id uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where user_id = p_user_id);
$$;
revoke all on function public.astra_has_profile(uuid) from public, anon, authenticated;
grant execute on function public.astra_has_profile(uuid) to service_role;

-- حد معدل دائم: true لو الطلب مسموح، ويسجل الضربة.
create or replace function public.astra_rate_limit(p_key text, p_limit int, p_window_seconds int)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  delete from public.rate_limit_hits
    where key = p_key and hit_at < now() - make_interval(secs => p_window_seconds);
  select count(*) into v_count from public.rate_limit_hits where key = p_key;
  if v_count >= p_limit then
    return false;
  end if;
  insert into public.rate_limit_hits (key) values (p_key);
  return true;
end;
$$;
revoke all on function public.astra_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function public.astra_rate_limit(text, int, int) to service_role;

-- حسم طلب موافقة معلّق واحد بمطابقة البصمة (مفتاح الخدمة بس).
create or replace function public.astra_decide_approval(
  p_user_id uuid, p_tool_id text, p_fingerprint text, p_approved boolean)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.approvals
    where user_id = p_user_id and tool_id = p_tool_id
      and fingerprint = p_fingerprint and status = 'pending'
    order by requested_at desc limit 1 for update;
  if v_id is null then
    return false;
  end if;
  update public.approvals
    set status = case when p_approved then 'approved' else 'rejected' end,
        decided_at = now()
    where id = v_id;
  return true;
end;
$$;
revoke all on function public.astra_decide_approval(uuid, text, text, boolean) from public, anon, authenticated;
grant execute on function public.astra_decide_approval(uuid, text, text, boolean) to service_role;

-- ---------- إقلاع صاحب المشروع (مرة واحدة، بعد أول تسجيل) ----------
-- 1) سجّل حسابك من واجهة Astra (إيميل + كلمة سر) — هتقف عند الدعوة.
-- 2) شغّل السطر ده مرة واحدة مع تغيير الكود لقيمة سرية من اختيارك:
--    insert into public.invites (code, owner_id, max_uses)
--    values ('غيّر-الكود-ده-لقيمة-سرية', null, 1);
-- 3) ادخل بالكود ده في شاشة الدعوة: هيتعمل ملفك ورابط دعوتك الشخصي (10).
-- 4) بعدها فعّل ASTRA_REQUIRE_AUTH=1 في Vercel عشان الجلسة والدعوة
--    يبقوا إلزاميين خادمياً على كل طلب.
