-- Video interaktif (YouTube). Jalankan SEKALI, setelah 017.
begin;
-- document: {"video": "<id youtube>", "soal": [{"detik": 30, "teks": "...", "opsi": ["..",".."], "benar": 0}]}
create table public.video_results (
  media_id uuid not null references public.media_contents(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  class_name text not null,
  soal jsonb not null,
  jawab jsonb not null default '{}'::jsonb,
  nilai int check (nilai between 0 and 100),
  updated_at timestamptz not null default now(),
  primary key (media_id, student_id)
);
alter table public.video_results enable row level security;
revoke all on public.video_results from anon, authenticated;

create function public.save_video(p_id uuid, p_school uuid, p_title text, p_status text, p_video text, p_soal jsonb, p_kelas uuid[])
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v uuid; q jsonb; n int; urut jsonb; doc jsonb;
begin
  if trim(coalesce(p_title, '')) = '' then raise exception 'Judul wajib diisi'; end if;
  if coalesce(p_video, '') !~ '^([A-Za-z0-9_-]{11})?$' then raise exception 'Alamat YouTube tidak dikenali'; end if;
  if jsonb_typeof(p_soal) is distinct from 'array' or length(p_soal::text) > 20000 then raise exception 'Isian terlalu panjang atau tidak sah'; end if;
  if jsonb_array_length(p_soal) > 20 then raise exception 'Maksimal 20 pertanyaan'; end if;
  for q in select * from jsonb_array_elements(p_soal) loop
    if coalesce(q->>'detik', '') !~ '^[0-9]{1,5}$' or jsonb_typeof(q->'opsi') is distinct from 'array' then
      raise exception 'Isi waktu tiap pertanyaan'; end if;
    n := jsonb_array_length(q->'opsi');
    if n not between 2 and 4 or coalesce(q->>'benar', '') !~ '^[0-3]$' or (q->>'benar')::int >= n then
      raise exception 'Tiap pertanyaan butuh 2-4 pilihan dan satu jawaban benar'; end if;
    if p_status = 'published' and (trim(coalesce(q->>'teks', '')) = ''
      or exists(select 1 from jsonb_array_elements_text(q->'opsi') o where trim(o) = '')) then
      raise exception 'Lengkapi teks pertanyaan dan pilihannya'; end if;
  end loop;
  if p_status = 'published' then
    if coalesce(p_video, '') = '' then raise exception 'Isi alamat video YouTube'; end if;
    if jsonb_array_length(p_soal) < 1 then raise exception 'Isi minimal satu pertanyaan'; end if;
    if coalesce(cardinality(p_kelas), 0) = 0 then raise exception 'Pilih minimal satu kelas'; end if;
  end if;
  select coalesce(jsonb_agg(x order by (x->>'detik')::int), '[]'::jsonb) into urut from jsonb_array_elements(p_soal) x;
  doc := jsonb_build_object('video', coalesce(p_video, ''), 'soal', urut);
  if p_id is null then
    insert into public.media_contents(school_id, created_by, title, media_type, status, document)
    values (p_school, auth.uid(), trim(p_title), 'interactive_video', p_status, doc) returning id into v;
  else
    update public.media_contents set title = trim(p_title), status = p_status, document = doc
    where id = p_id and media_type = 'interactive_video' returning id into v;
    if v is null then raise exception 'Video tidak ditemukan atau tidak diizinkan'; end if;
    delete from public.media_classes where media_id = v;
  end if;
  insert into public.media_classes(media_id, class_id) select v, k from unnest(p_kelas) k;
  return v;
end $$;

-- Tanpa kunci jawaban
create function public.my_videos(p_school uuid)
returns table(id uuid, title text, video text, soal jsonb, jawab jsonb, nilai int)
language sql stable security definer set search_path = '' as $$
  select c.id, c.title, c.document->>'video',
    (select jsonb_agg(q.x - 'benar' order by q.n)
      from jsonb_array_elements(coalesce(r.soal, c.document->'soal')) with ordinality q(x, n)),
    coalesce(r.jawab, '{}'::jsonb), r.nilai
  from public.school_memberships s
  join public.media_classes mc on mc.class_id = s.class_id
  join public.media_contents c on c.id = mc.media_id and c.school_id = s.school_id
  left join public.video_results r on r.media_id = c.id and r.student_id = s.user_id
  where s.school_id = p_school and s.user_id = auth.uid() and s.role = 'student' and s.status = 'active'
    and c.media_type = 'interactive_video' and c.status = 'published'
  order by c.updated_at desc
$$;

-- Jawaban pertama tiap soal yang dihitung. Nilai muncul setelah semua soal dijawab.
create function public.answer_video(p_media uuid, p_no int, p_pilih int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_class text; v_soal jsonb; r public.video_results; total int; benar int;
begin
  select k.name, c.document->'soal' into v_class, v_soal
  from public.media_contents c
  join public.school_memberships s on s.school_id = c.school_id and s.user_id = auth.uid()
    and s.role = 'student' and s.status = 'active'
  join public.media_classes mc on mc.media_id = c.id and mc.class_id = s.class_id
  join public.classes k on k.id = s.class_id
  where c.id = p_media and c.media_type = 'interactive_video' and c.status = 'published';
  if v_class is null then raise exception 'Video tidak tersedia'; end if;
  insert into public.video_results(media_id, student_id, class_name, soal)
  values (p_media, auth.uid(), v_class, v_soal) on conflict (media_id, student_id) do nothing;
  select * into r from public.video_results where media_id = p_media and student_id = auth.uid() for update;
  total := jsonb_array_length(r.soal);
  if p_no is null or p_no < 0 or p_no >= total or p_pilih is null or p_pilih < 0
    or p_pilih >= jsonb_array_length(r.soal->p_no->'opsi') then raise exception 'Jawaban tidak sah'; end if;
  if not r.jawab ? p_no::text then r.jawab := r.jawab || jsonb_build_object(p_no::text, p_pilih); end if;
  if (select count(*) from jsonb_object_keys(r.jawab)) = total then
    select count(*) into benar from generate_series(0, total - 1) i
    where (r.jawab->>(i::text))::int = (r.soal->i->>'benar')::int;
    r.nilai := round(benar * 100.0 / total);
  end if;
  update public.video_results set jawab = r.jawab, nilai = r.nilai, updated_at = now()
  where media_id = p_media and student_id = auth.uid();
  return jsonb_build_object('betul', (r.jawab->>(p_no::text))::int = (r.soal->p_no->>'benar')::int,
    'pilih', (r.jawab->>(p_no::text))::int, 'nilai', r.nilai);
end $$;

create function public.video_scores(p_media uuid)
returns table(student_id uuid, student_name text, class_name text, dijawab int, total int, nilai int)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not coalesce(private.can_edit_media(p_media), false) then raise exception 'Tidak diizinkan'; end if;
  return query select v.student_id, p.full_name, v.class_name,
      (select count(*) from jsonb_object_keys(v.jawab))::int, jsonb_array_length(v.soal), v.nilai
    from public.video_results v join public.profiles p on p.id = v.student_id
    where v.media_id = p_media order by v.class_name, p.full_name;
end $$;

create function public.reset_video(p_media uuid, p_student uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(private.can_edit_media(p_media), false) then raise exception 'Tidak diizinkan'; end if;
  delete from public.video_results where media_id = p_media and student_id = p_student;
end $$;

-- Rekap: kuis + game + LKPD + video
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
  return query
    select v.student_id::text, p.full_name, c.id, 'Video: ' || c.title, v.nilai
    from public.video_results v join public.media_contents c on c.id = v.media_id
      join public.profiles p on p.id = v.student_id
    where c.school_id = p_school and (v_admin or c.created_by = auth.uid()) and v.class_name = p_class
      and v.nilai is not null;
end $$;

revoke all on function public.save_video(uuid,uuid,text,text,text,jsonb,uuid[]), public.my_videos(uuid),
  public.answer_video(uuid,int,int), public.video_scores(uuid), public.reset_video(uuid,uuid) from public, anon;
grant execute on function public.save_video(uuid,uuid,text,text,text,jsonb,uuid[]), public.my_videos(uuid),
  public.answer_video(uuid,int,int), public.video_scores(uuid), public.reset_video(uuid,uuid) to authenticated;
commit;
