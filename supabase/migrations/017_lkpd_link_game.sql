-- LKPD Digital dan tautan game. Jalankan SEKALI, setelah 016.
begin;

-- ===== Tautan tamu untuk game =====
create table public.game_links (
  media_id uuid primary key references public.media_contents(id) on delete cascade,
  code text not null unique,
  expires_at timestamptz not null
);
create table public.game_guest_results (
  media_id uuid not null references public.media_contents(id) on delete cascade,
  kunci text not null,
  name text not null,
  best int not null check (best between 0 and 100),
  plays int not null default 1,
  primary key (media_id, kunci)
);
alter table public.game_links enable row level security;
alter table public.game_guest_results enable row level security;
revoke all on public.game_links, public.game_guest_results from anon, authenticated;

-- Ambil tautan yang masih berlaku; p_baru = buat kode baru
create function public.game_link(p_media uuid, p_baru boolean default false) returns text
language plpgsql security definer set search_path = '' as $$
declare v text;
begin
  if not coalesce(private.can_edit_media(p_media), false) or not exists(select 1 from public.media_contents
    where id = p_media and media_type = 'game' and status = 'published')
  then raise exception 'Tidak diizinkan atau game belum terbit'; end if;
  select code into v from public.game_links where media_id = p_media and expires_at > now();
  if v is null or p_baru then
    v := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
    insert into public.game_links values (p_media, v, now() + interval '7 days')
    on conflict (media_id) do update set code = excluded.code, expires_at = excluded.expires_at;
  end if;
  return v;
end $$;

create function public.stop_game_link(p_media uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(private.can_edit_media(p_media), false) then raise exception 'Tidak diizinkan'; end if;
  delete from public.game_links where media_id = p_media;
end $$;

create function private.game_tamu(p_code text) returns uuid
language sql stable set search_path = '' as $$
  select l.media_id from public.game_links l join public.media_contents c on c.id = l.media_id
  where l.code = upper(trim(p_code)) and l.expires_at > now() and c.status = 'published'
$$;
revoke all on function private.game_tamu(text) from public;

create function public.open_guest_game(p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  select jsonb_build_object('title', title, 'pasangan', document->'pasangan') into v
  from public.media_contents where id = private.game_tamu(p_code);
  if v is null then raise exception 'Tautan game tidak berlaku'; end if;
  return v;
end $$;

create function public.submit_guest_game(p_code text, p_nama text, p_salah int) returns int
language plpgsql security definer set search_path = '' as $$
declare v_media uuid := private.game_tamu(p_code); n int; v int; k text := private.norm(p_nama);
begin
  if v_media is null then raise exception 'Tautan game tidak berlaku'; end if;
  if length(trim(coalesce(p_nama, ''))) not between 1 and 60 then raise exception 'Isi nama (maksimal 60 huruf)'; end if;
  if p_salah is null or p_salah < 0 or p_salah > 10000 then raise exception 'Data permainan tidak sah'; end if;
  select jsonb_array_length(document->'pasangan') into n from public.media_contents where id = v_media for update;
  if (select count(*) from public.game_guest_results where media_id = v_media) >= 500
    and not exists(select 1 from public.game_guest_results where media_id = v_media and kunci = k)
  then raise exception 'Daftar pemain tamu sudah penuh'; end if;
  v := round(n * 100.0 / (n + p_salah));
  insert into public.game_guest_results as r (media_id, kunci, name, best) values (v_media, k, trim(p_nama), v)
  on conflict (media_id, kunci) do update set best = greatest(r.best, excluded.best), plays = r.plays + 1;
  return v;
end $$;

-- Skor guru: akun + tamu
create or replace function public.game_scores(p_media uuid)
returns table(student_name text, class_name text, best int, plays int)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not coalesce(private.can_edit_media(p_media), false) then raise exception 'Tidak diizinkan'; end if;
  return query
    select p.full_name, r.class_name, r.best, r.plays from public.game_results r
      join public.profiles p on p.id = r.student_id where r.media_id = p_media
    union all
    select g.name, 'Tamu', g.best, g.plays from public.game_guest_results g where g.media_id = p_media
    order by 2, 1;
end $$;

-- ===== LKPD =====
-- document: {"petunjuk": "...", "soal": ["...", "..."]}
create table public.worksheet_answers (
  media_id uuid not null references public.media_contents(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  class_name text not null,
  soal jsonb not null,
  jawab jsonb not null,
  status text not null default 'draf' check (status in ('draf','dikirim','dinilai')),
  nilai int check (nilai between 0 and 100),
  komentar text not null default '',
  updated_at timestamptz not null default now(),
  primary key (media_id, student_id)
);
alter table public.worksheet_answers enable row level security;
revoke all on public.worksheet_answers from anon, authenticated;

create function public.save_lkpd(p_id uuid, p_school uuid, p_title text, p_status text, p_petunjuk text, p_soal jsonb, p_kelas uuid[])
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v uuid; n int; doc jsonb;
begin
  if trim(coalesce(p_title, '')) = '' then raise exception 'Judul wajib diisi'; end if;
  if jsonb_typeof(p_soal) is distinct from 'array' or length(p_soal::text) > 15000
    or length(coalesce(p_petunjuk, '')) > 2000 then raise exception 'Isian LKPD terlalu panjang atau tidak sah'; end if;
  n := jsonb_array_length(p_soal);
  if n > 20 then raise exception 'Maksimal 20 pertanyaan'; end if;
  if p_status = 'published' then
    if n < 1 or exists(select 1 from jsonb_array_elements_text(p_soal) s where trim(s) = '') then
      raise exception 'Isi semua pertanyaan'; end if;
    if coalesce(cardinality(p_kelas), 0) = 0 then raise exception 'Pilih minimal satu kelas'; end if;
  end if;
  doc := jsonb_build_object('petunjuk', coalesce(p_petunjuk, ''), 'soal', p_soal);
  if p_id is null then
    insert into public.media_contents(school_id, created_by, title, media_type, status, document)
    values (p_school, auth.uid(), trim(p_title), 'worksheet', p_status, doc) returning id into v;
  else
    update public.media_contents set title = trim(p_title), status = p_status, document = doc
    where id = p_id and media_type = 'worksheet' returning id into v;
    if v is null then raise exception 'LKPD tidak ditemukan atau tidak diizinkan'; end if;
    delete from public.media_classes where media_id = v;
  end if;
  insert into public.media_classes(media_id, class_id) select v, k from unnest(p_kelas) k;
  return v;
end $$;

create function public.my_worksheets(p_school uuid)
returns table(id uuid, title text, petunjuk text, soal jsonb, jawab jsonb, status text, nilai int, komentar text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.title, c.document->>'petunjuk', coalesce(w.soal, c.document->'soal'), w.jawab, w.status, w.nilai, w.komentar
  from public.school_memberships s
  join public.media_classes mc on mc.class_id = s.class_id
  join public.media_contents c on c.id = mc.media_id and c.school_id = s.school_id
  left join public.worksheet_answers w on w.media_id = c.id and w.student_id = s.user_id
  where s.school_id = p_school and s.user_id = auth.uid() and s.role = 'student' and s.status = 'active'
    and c.media_type = 'worksheet' and c.status = 'published'
  order by c.updated_at desc
$$;

-- p_kirim = false menyimpan draf; true mengirim ke guru (tidak bisa diubah kecuali dikembalikan)
create function public.save_lkpd_answer(p_media uuid, p_jawab jsonb, p_kirim boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_class text; v_soal jsonb; w public.worksheet_answers;
begin
  select k.name, c.document->'soal' into v_class, v_soal
  from public.media_contents c
  join public.school_memberships s on s.school_id = c.school_id and s.user_id = auth.uid()
    and s.role = 'student' and s.status = 'active'
  join public.media_classes mc on mc.media_id = c.id and mc.class_id = s.class_id
  join public.classes k on k.id = s.class_id
  where c.id = p_media and c.media_type = 'worksheet' and c.status = 'published';
  if v_class is null then raise exception 'LKPD tidak tersedia'; end if;
  select * into w from public.worksheet_answers where media_id = p_media and student_id = auth.uid() for update;
  if w.status <> 'draf' then raise exception 'LKPD sudah dikirim'; end if;
  -- Pertanyaan dikunci saat siswa mulai, agar jawaban tidak tertukar bila guru mengubah LKPD
  v_soal := coalesce(w.soal, v_soal);
  if jsonb_typeof(p_jawab) is distinct from 'array' or jsonb_array_length(p_jawab) <> jsonb_array_length(v_soal)
    or exists(select 1 from jsonb_array_elements(p_jawab) x where jsonb_typeof(x) <> 'string' or length(x #>> '{}') > 2000)
  then raise exception 'Jawaban tidak sah (maksimal 2000 huruf per nomor)'; end if;
  if p_kirim and exists(select 1 from jsonb_array_elements_text(p_jawab) x where trim(x) = '') then
    raise exception 'Jawab semua pertanyaan sebelum mengirim'; end if;
  insert into public.worksheet_answers(media_id, student_id, class_name, soal, jawab, status)
  values (p_media, auth.uid(), v_class, v_soal, p_jawab, case when p_kirim then 'dikirim' else 'draf' end)
  on conflict (media_id, student_id) do update
    set jawab = excluded.jawab, status = excluded.status, class_name = excluded.class_name, updated_at = now();
end $$;

create function public.lkpd_submissions(p_media uuid)
returns table(student_id uuid, student_name text, class_name text, soal jsonb, jawab jsonb, status text, nilai int, komentar text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not coalesce(private.can_edit_media(p_media), false) then raise exception 'Tidak diizinkan'; end if;
  return query select w.student_id, p.full_name, w.class_name, w.soal, w.jawab, w.status, w.nilai, w.komentar
    from public.worksheet_answers w join public.profiles p on p.id = w.student_id
    where w.media_id = p_media and w.status <> 'draf' order by w.class_name, p.full_name;
end $$;

create function public.grade_lkpd(p_media uuid, p_student uuid, p_nilai int, p_komentar text, p_kembalikan boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(private.can_edit_media(p_media), false) then raise exception 'Tidak diizinkan'; end if;
  if length(coalesce(p_komentar, '')) > 1000 then raise exception 'Komentar maksimal 1000 huruf'; end if;
  if not p_kembalikan and (p_nilai is null or p_nilai not between 0 and 100) then raise exception 'Isi nilai 0 sampai 100'; end if;
  update public.worksheet_answers set komentar = coalesce(p_komentar, ''),
    nilai = case when p_kembalikan then null else p_nilai end,
    status = case when p_kembalikan then 'draf' else 'dinilai' end, updated_at = now()
  where media_id = p_media and student_id = p_student and status <> 'draf';
  if not found then raise exception 'Jawaban tidak ditemukan'; end if;
end $$;

-- Rekap: kuis + game + LKPD yang sudah dinilai
create or replace function public.class_recap(p_school uuid, p_class text)
returns table(kunci text, student_name text, media_id uuid, title text, nilai int)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_admin boolean := private.has_role(p_school, array['school_admin']);
begin
  if not (v_admin or private.has_role(p_school, array['teacher'])) then raise exception 'Tidak diizinkan'; end if;
  return query
    select coalesce(a.student_id::text, 'tamu:' || private.norm(a.student_name)) as kunci,
      max(a.student_name), c.id, c.title,
      max(round(a.score / nullif(a.max_score, 0) * 100))::int
    from public.quiz_attempts a join public.media_contents c on c.id = a.media_id
    where c.school_id = p_school and (v_admin or c.created_by = auth.uid())
      and a.class_name = p_class and a.submitted_at is not null
    group by 1, c.id, c.title
    union all
    select r.student_id::text, p.full_name, c.id, 'Game: ' || c.title, r.best
    from public.game_results r join public.media_contents c on c.id = r.media_id
      join public.profiles p on p.id = r.student_id
    where c.school_id = p_school and (v_admin or c.created_by = auth.uid()) and r.class_name = p_class
    union all
    select w.student_id::text, p.full_name, c.id, 'LKPD: ' || c.title, w.nilai
    from public.worksheet_answers w join public.media_contents c on c.id = w.media_id
      join public.profiles p on p.id = w.student_id
    where c.school_id = p_school and (v_admin or c.created_by = auth.uid()) and w.class_name = p_class
      and w.status = 'dinilai';
end $$;

revoke all on function public.game_link(uuid,boolean), public.stop_game_link(uuid), public.open_guest_game(text),
  public.submit_guest_game(text,text,int), public.save_lkpd(uuid,uuid,text,text,text,jsonb,uuid[]),
  public.my_worksheets(uuid), public.save_lkpd_answer(uuid,jsonb,boolean), public.lkpd_submissions(uuid),
  public.grade_lkpd(uuid,uuid,int,text,boolean) from public, anon;
grant execute on function public.game_link(uuid,boolean), public.stop_game_link(uuid),
  public.save_lkpd(uuid,uuid,text,text,text,jsonb,uuid[]), public.my_worksheets(uuid),
  public.save_lkpd_answer(uuid,jsonb,boolean), public.lkpd_submissions(uuid),
  public.grade_lkpd(uuid,uuid,int,text,boolean) to authenticated;
grant execute on function public.open_guest_game(text), public.submit_guest_game(text,text,int) to anon, authenticated;
commit;
