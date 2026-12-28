-- Ujian lebih aman. Jalankan SEKALI, setelah 013.
-- Perhatian: tautan tamu yang dibuat sebelum ini tidak berlaku lagi (buat ulang bila perlu).
begin;

alter table public.quiz_access add column tamu boolean not null default false;
alter table public.quiz_attempts add column deadline timestamptz, add column answers jsonb;
-- Sesi lama yang sudah basi memang dibuang oleh aturan lama
delete from public.quiz_attempts where submitted_at is null and started_at <= now() - interval '3 hours';
update public.quiz_attempts set deadline = started_at + interval '3 hours' where submitted_at is null;

-- Pengaturan kuis ada di media_contents.document: {"durasi": menit, "acak": true/false}
create function private.menit(d jsonb) returns int language sql immutable set search_path = '' as $$
  select case when d->>'durasi' ~ '^[0-9]{1,3}$' and (d->>'durasi')::int between 1 and 180
    then (d->>'durasi')::int else 180 end
$$;

-- Salinan soal + kunci untuk satu pengerjaan; urutan diacak di sini agar tetap sama saat dilanjutkan
create function private.salinan(p_media uuid, p_acak boolean) returns jsonb
language sql volatile set search_path = '' as $$
  select jsonb_agg(x.soal order by x.urut) from (
    select case when p_acak then random() else q.position end as urut,
      jsonb_build_object('type', q.question_type, 'text', q.question_text, 'image', q.image_path, 'points', q.points,
        'options', (select jsonb_agg(jsonb_build_object('text', o.option_text, 'correct', o.is_correct, 'match', o.match_text)
          order by case when p_acak and q.question_type in ('multiple_choice','matching') then random() else o.position end)
          from public.quiz_options o where o.question_id = q.id)) as soal
    from public.quiz_questions q where q.media_id = p_media) x
$$;

-- Hitung nilai dan tutup satu pengerjaan. Jawaban berbentuk aneh dihitung salah, bukan error.
create function private.selesaikan(p_attempt uuid, p_jawab jsonb) returns void
language plpgsql set search_path = '' as $$
declare v_snap jsonb; q jsonb; i int := 0; v_score numeric := 0; v_max numeric := 0; benar boolean;
begin
  select snapshot into v_snap from public.quiz_attempts where id = p_attempt and submitted_at is null;
  if v_snap is null then return; end if;
  for q in select * from jsonb_array_elements(v_snap) loop
    v_max := v_max + (q->>'points')::numeric;
    if q->>'type' = 'short_answer' then
      benar := private.norm(p_jawab->>i) <> '' and exists(select 1 from jsonb_array_elements(q->'options') o
        where private.norm(o->>'text') = private.norm(p_jawab->>i));
    elsif q->>'type' = 'matching' then
      benar := not exists(select 1 from jsonb_array_elements(q->'options') with ordinality x(o, m)
        where private.norm(p_jawab->i->>(m::int - 1)) <> private.norm(o->>'match'));
    elsif p_jawab->>i ~ '^[0-9]{1,3}$' then
      benar := coalesce((q->'options'->((p_jawab->>i)::int)->>'correct')::boolean, false);
    else
      benar := false;
    end if;
    if benar then v_score := v_score + (q->>'points')::numeric; end if;
    i := i + 1;
  end loop;
  update public.quiz_attempts set score = v_score, max_score = v_max, answers = p_jawab,
    submitted_at = least(now(), coalesce(deadline, now())) where id = p_attempt;
end $$;

-- Tutup pengerjaan yang waktunya habis memakai jawaban terakhir yang tersimpan
create function private.tutup(p_media uuid) returns void
language plpgsql set search_path = '' as $$
declare r record;
begin
  for r in select id, student_id, answers from public.quiz_attempts
    where media_id = p_media and submitted_at is null and deadline < now() - interval '30 seconds'
    for update skip locked
  loop
    -- Tamu yang tidak menjawab apa pun tidak dicatat
    if r.student_id is null and r.answers is null then delete from public.quiz_attempts where id = r.id;
    else perform private.selesaikan(r.id, r.answers); end if;
  end loop;
end $$;

-- Data sesi untuk siswa: tanpa kunci
create function private.sesi(p_attempt uuid) returns jsonb
language sql volatile set search_path = '' as $$
  select jsonb_build_object('attempt', a.id, 'title', c.title, 'nama', a.student_name,
    'questions', private.tampilan(a.snapshot), 'jawab', a.answers,
    'sisa', greatest(0, ceil(extract(epoch from a.deadline - now())))::int)
  from public.quiz_attempts a join public.media_contents c on c.id = a.media_id where a.id = p_attempt
$$;
revoke all on function private.menit(jsonb), private.salinan(uuid,boolean), private.selesaikan(uuid,jsonb),
  private.tutup(uuid), private.sesi(uuid) from public;

-- Satu kuis hanya boleh satu cara pada satu waktu: akun siswa ATAU tautan tamu
drop function public.create_access_code(uuid, uuid);
create function public.create_access_code(p_media uuid, p_class uuid, p_tamu boolean default false) returns text
language plpgsql security definer set search_path = '' as $$
declare v text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
begin
  if not coalesce(private.can_edit_media(p_media), false) or not exists(
    select 1 from public.media_contents m join public.classes c on c.school_id = m.school_id
    where m.id = p_media and c.id = p_class and m.media_type = 'quiz' and m.status = 'published')
  then raise exception 'Tidak diizinkan atau kuis belum terbit'; end if;
  -- Kunci baris kuis agar dua permintaan bersamaan tidak mencampur cara
  perform 1 from public.media_contents where id = p_media for update;
  if exists(select 1 from public.quiz_access where media_id = p_media and class_id <> p_class
      and tamu <> p_tamu and expires_at > now()) then
    raise exception '%', case when p_tamu
      then 'Kuis ini sedang ditugaskan ke akun siswa. Tautan tamu akan membuka celah mencoba berulang. Salin kuis atau tunggu tugasnya berakhir.'
      else 'Kuis ini masih punya tautan tamu aktif untuk kelas lain. Tunggu tautannya berakhir atau salin kuis.' end;
  end if;
  insert into public.quiz_access(media_id, class_id, code_hash, expires_at, tamu)
  values (p_media, p_class, encode(sha256(convert_to(v, 'UTF8')), 'hex'), now() + interval '7 days', p_tamu)
  on conflict (media_id, class_id) do update
    set code_hash = excluded.code_hash, expires_at = excluded.expires_at, used_count = 0, tamu = excluded.tamu;
  return v;
end $$;

create or replace function public.start_quiz(p_code text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_media uuid; v_class uuid; v_doc jsonb; v_id uuid;
begin
  if length(trim(coalesce(p_name, ''))) not between 1 and 60 then raise exception 'Isi nama (maksimal 60 huruf)'; end if;
  update public.quiz_access a set used_count = used_count + 1
  from public.media_contents c
  where c.id = a.media_id and c.status = 'published' and a.tamu
    and a.code_hash = encode(sha256(convert_to(upper(trim(p_code)), 'UTF8')), 'hex')
    and a.expires_at > now() and a.used_count < 500
  returning a.media_id, a.class_id, c.document into v_media, v_class, v_doc;
  if v_media is null then raise exception 'Kode tidak berlaku'; end if;

  insert into public.quiz_attempts(media_id, student_name, snapshot, class_name, deadline)
  values (v_media, trim(p_name), private.salinan(v_media, coalesce(v_doc->>'acak' = 'true', false)),
    (select name from public.classes where id = v_class), now() + make_interval(mins => private.menit(v_doc)))
  returning id into v_id;
  return private.sesi(v_id);
end $$;

create or replace function public.start_assigned(p_media uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_class text; v_doc jsonb; v_name text; v_id uuid;
begin
  select k.name, c.document into v_class, v_doc
  from public.media_contents c
  join public.school_memberships s on s.school_id = c.school_id and s.user_id = auth.uid()
    and s.role = 'student' and s.status = 'active'
  join public.quiz_access a on a.media_id = c.id and a.class_id = s.class_id and a.expires_at > now() and not a.tamu
  join public.classes k on k.id = s.class_id
  where c.id = p_media and c.status = 'published';
  if v_class is null then raise exception 'Kuis tidak tersedia'; end if;

  perform private.tutup(p_media);
  select coalesce(nullif(trim(full_name), ''), 'Siswa') into v_name from public.profiles where id = auth.uid();
  insert into public.quiz_attempts(media_id, student_id, student_name, class_name, snapshot, deadline)
  values (p_media, auth.uid(), v_name, v_class,
    private.salinan(p_media, coalesce(v_doc->>'acak' = 'true', false)),
    now() + make_interval(mins => private.menit(v_doc)))
  on conflict (media_id, student_id) where student_id is not null do nothing;
  select id into v_id from public.quiz_attempts
  where media_id = p_media and student_id = auth.uid() and submitted_at is null;
  -- Tidak raise: penutupan di atas harus tetap tersimpan
  if v_id is null then return jsonb_build_object('habis', true); end if;
  return private.sesi(v_id);
end $$;

-- Lanjutkan sesi tamu setelah halaman dimuat ulang. Null = sudah tidak bisa dilanjutkan.
create function public.lanjut_quiz(p_attempt uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.quiz_attempts where id = p_attempt and submitted_at is null
    and deadline > now() and student_id is null) then return null; end if;
  return private.sesi(p_attempt);
end $$;

create function public.save_answers(p_attempt uuid, p_answers jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if jsonb_typeof(p_answers) <> 'array' or length(p_answers::text) > 20000 then return false; end if;
  update public.quiz_attempts set answers = p_answers
  where id = p_attempt and submitted_at is null and deadline > now() - interval '30 seconds'
    and (student_id is null or student_id = auth.uid());
  return found;
end $$;

-- Aman dikirim ulang: sesi yang sudah ditutup mengembalikan skor yang sama.
-- Lewat batas waktu (+30 detik), hanya jawaban tersimpan yang dinilai.
create or replace function public.submit_quiz(p_attempt uuid, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a record;
begin
  select * into a from public.quiz_attempts
  where id = p_attempt and (student_id is null or student_id = auth.uid()) for update;
  if a.id is null then raise exception 'Sesi tidak ditemukan'; end if;
  if a.submitted_at is null then
    if now() <= a.deadline + interval '30 seconds' then
      if jsonb_typeof(p_answers) is distinct from 'array' or length(p_answers::text) > 20000 then
        raise exception 'Jawaban tidak sah'; end if;
      perform private.selesaikan(p_attempt, p_answers);
    else
      perform private.selesaikan(p_attempt, a.answers);
    end if;
  end if;
  return (select jsonb_build_object('score', score, 'max', max_score) from public.quiz_attempts where id = p_attempt);
end $$;

create or replace function public.my_quizzes(p_school uuid)
returns table(media_id uuid, title text, score numeric, max_score numeric, done boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, c.title, t.score::numeric, t.max_score::numeric, t.submitted_at is not null
  from public.school_memberships s
  join public.quiz_access a on a.class_id = s.class_id and a.expires_at > now() and not a.tamu
  join public.media_contents c on c.id = a.media_id and c.status = 'published' and c.school_id = s.school_id
  left join public.quiz_attempts t on t.media_id = c.id and t.student_id = s.user_id
  where s.school_id = p_school and s.user_id = auth.uid() and s.role = 'student' and s.status = 'active'
  order by c.title
$$;

-- Dipanggil layar sebelum memuat nilai, ringkasan, rekap, atau daftar tugas
create function public.tutup_kedaluwarsa(p_school uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m uuid;
begin
  if not coalesce(private.has_role(p_school, array['school_admin','teacher','student']), false) then return; end if;
  for m in select distinct c.id from public.media_contents c join public.quiz_attempts t on t.media_id = c.id
    where c.school_id = p_school and t.submitted_at is null and t.deadline < now() - interval '30 seconds'
  loop perform private.tutup(m); end loop;
end $$;

create or replace function public.quiz_results(p_media uuid)
returns table(id uuid, akun boolean, student_name text, class_name text, score numeric, max_score numeric, submitted_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(private.can_edit_media(p_media), false) then raise exception 'Tidak diizinkan'; end if;
  perform private.tutup(p_media);
  return query select a.id, a.student_id is not null, a.student_name, a.class_name, a.score::numeric, a.max_score::numeric, a.submitted_at
    from public.quiz_attempts a where a.media_id = p_media and a.submitted_at is not null
    order by a.class_name, a.student_name;
end $$;

revoke all on function public.create_access_code(uuid,uuid,boolean), public.lanjut_quiz(uuid),
  public.save_answers(uuid,jsonb), public.tutup_kedaluwarsa(uuid) from public, anon;
grant execute on function public.create_access_code(uuid,uuid,boolean), public.tutup_kedaluwarsa(uuid) to authenticated;
grant execute on function public.lanjut_quiz(uuid), public.save_answers(uuid,jsonb) to anon, authenticated;
commit;
