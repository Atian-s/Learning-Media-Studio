-- Jalankan SEKALI di project Supabase baru.
begin;
create schema if not exists private;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  avatar_url text,
  platform_role text not null default 'user' check (platform_role in ('user','super_admin')),
  created_at timestamptz not null default now()
);
create table public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null unique,
  created_at timestamptz not null default now()
);
create table public.school_memberships (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('school_admin','teacher','student')),
  status text not null default 'pending' check (status in ('pending','active','rejected','suspended')),
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  joined_at timestamptz not null default now(),
  unique (school_id, user_id)
);
create table public.media_contents (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  created_by uuid not null references public.profiles(id),
  title text not null,
  media_type text not null check (media_type in ('simulation','quiz','game','interactive_video','presentation','website','worksheet')),
  document jsonb not null default '{}',
  status text not null default 'draft' check (status in ('draft','review','published','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  media_id uuid not null references public.media_contents(id) on delete cascade,
  question_text text not null,
  question_type text not null check (question_type in ('multiple_choice','true_false','short_answer','matching','ordering','drag_drop')),
  points numeric(8,2) not null default 1,
  position int not null default 0
);
create table public.quiz_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.quiz_questions(id) on delete cascade,
  option_text text not null,
  position int not null default 0,
  is_correct boolean not null default false
);
create index on public.school_memberships(user_id, status);
create index on public.media_contents(school_id);

-- Fungsi bantu (security definer agar RLS tidak berputar)
create function private.has_role(p_school uuid, p_roles text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.school_memberships m
    where m.school_id = p_school and m.user_id = auth.uid()
      and m.status = 'active' and m.role = any(p_roles))
$$;
create function private.can_edit_media(p_media uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.media_contents c where c.id = p_media and (
    private.has_role(c.school_id, array['school_admin'])
    or (c.created_by = auth.uid() and private.has_role(c.school_id, array['teacher']))))
$$;
create function private.can_see_profile(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.school_memberships m
    where m.user_id = p_user and private.has_role(m.school_id, array['school_admin']))
$$;
revoke all on all functions in schema private from public;
grant usage on schema private to authenticated;
grant execute on all functions in schema private to authenticated;

-- Profil otomatis; peran TIDAK diambil dari metadata browser
create function private.new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
for each row execute function private.new_user();

create function private.protect_media() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.created_by is distinct from old.created_by or new.school_id is distinct from old.school_id then
    raise exception 'Kepemilikan media tidak boleh diubah';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger protect_media before update on public.media_contents
for each row execute function private.protect_media();

-- RLS di SEMUA tabel, hak akses seminimal mungkin
alter table public.profiles enable row level security;
alter table public.schools enable row level security;
alter table public.school_memberships enable row level security;
alter table public.media_contents enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.quiz_options enable row level security;

revoke all on public.profiles, public.schools, public.school_memberships,
  public.media_contents, public.quiz_questions, public.quiz_options from anon, authenticated;
grant select on public.profiles, public.schools, public.school_memberships to authenticated;
grant update (full_name, avatar_url) on public.profiles to authenticated;
grant select, insert, update, delete on public.media_contents, public.quiz_questions, public.quiz_options to authenticated;

create policy p_read on public.profiles for select to authenticated
  using (id = auth.uid() or private.can_see_profile(id));
create policy p_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy m_read on public.school_memberships for select to authenticated
  using (user_id = auth.uid() or private.has_role(school_id, array['school_admin']));
create policy s_read on public.schools for select to authenticated
  using (exists(select 1 from public.school_memberships m where m.school_id = schools.id and m.user_id = auth.uid()));

-- Siswa tidak membaca tabel media langsung (nanti lewat fungsi server)
create policy c_read on public.media_contents for select to authenticated using (
  private.has_role(school_id, array['school_admin'])
  or (private.has_role(school_id, array['teacher']) and (created_by = auth.uid() or status = 'published')));
create policy c_insert on public.media_contents for insert to authenticated with check (
  created_by = auth.uid() and private.has_role(school_id, array['teacher','school_admin']));
create policy c_update on public.media_contents for update to authenticated
  using (private.has_role(school_id, array['school_admin']) or (created_by = auth.uid() and private.has_role(school_id, array['teacher'])))
  with check (private.has_role(school_id, array['school_admin']) or (created_by = auth.uid() and private.has_role(school_id, array['teacher'])));
create policy c_delete on public.media_contents for delete to authenticated
  using (private.has_role(school_id, array['school_admin']) or (created_by = auth.uid() and private.has_role(school_id, array['teacher'])));
create policy q_all on public.quiz_questions for all to authenticated
  using (private.can_edit_media(media_id)) with check (private.can_edit_media(media_id));
create policy o_all on public.quiz_options for all to authenticated
  using (exists(select 1 from public.quiz_questions q where q.id = question_id and private.can_edit_media(q.media_id)))
  with check (exists(select 1 from public.quiz_questions q where q.id = question_id and private.can_edit_media(q.media_id)));

-- Aksi yang hanya boleh lewat server
create function public.join_school(p_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if auth.uid() is null then raise exception 'Harus masuk dahulu'; end if;
  select id into v from public.schools where code = upper(trim(p_code));
  if v is null then raise exception 'Kode sekolah tidak ditemukan'; end if;
  insert into public.school_memberships(school_id, user_id, role)
  values (v, auth.uid(), 'teacher') on conflict (school_id, user_id) do nothing;
end $$;
create function public.set_membership_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.school_memberships m
  set status = p_status, approved_by = auth.uid(), approved_at = now()
  where m.id = p_id and m.role <> 'school_admin'
    and private.has_role(m.school_id, array['school_admin']);
  if not found then raise exception 'Tidak diizinkan'; end if;
end $$;
revoke all on function public.join_school(text), public.set_membership_status(uuid,text) from public, anon;
grant execute on function public.join_school(text), public.set_membership_status(uuid,text) to authenticated;
commit;
