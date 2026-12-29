-- Game edukatif: kartu memori. Jalankan SEKALI, setelah 015.
-- Skor dihitung dari laporan perangkat siswa, jadi untuk latihan, bukan untuk ujian.
begin;
create table public.game_results (
  media_id uuid not null references public.media_contents(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  class_name text not null,
  best int not null check (best between 0 and 100),
  plays int not null default 1,
  updated_at timestamptz not null default now(),
  primary key (media_id, student_id)
);
alter table public.game_results enable row level security;
revoke all on public.game_results from anon, authenticated;

-- document: {"pasangan": [{"a": "...", "b": "..."}]}
create function public.save_game(p_id uuid, p_school uuid, p_title text, p_status text, p_pasangan jsonb, p_kelas uuid[])
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v uuid; n int;
begin
  if trim(coalesce(p_title, '')) = '' then raise exception 'Judul wajib diisi'; end if;
  if jsonb_typeof(p_pasangan) is distinct from 'array' or length(p_pasangan::text) > 5000 then raise exception 'Isian kartu tidak sah'; end if;
  n := jsonb_array_length(p_pasangan);
  if n > 10 then raise exception 'Maksimal 10 pasangan'; end if;
  if p_status = 'published' then
    if n < 2 then raise exception 'Isi minimal 2 pasangan'; end if;
    if exists(select 1 from jsonb_array_elements(p_pasangan) x
      where trim(coalesce(x->>'a', '')) = '' or trim(coalesce(x->>'b', '')) = '') then raise exception 'Lengkapi kedua sisi tiap pasangan'; end if;
    if (select count(distinct lower(trim(t))) from jsonb_array_elements(p_pasangan) x, lateral (values (x->>'a'), (x->>'b')) s(t)) <> n * 2
      then raise exception 'Isi setiap kartu harus berbeda'; end if;
    if coalesce(cardinality(p_kelas), 0) = 0 then raise exception 'Pilih minimal satu kelas'; end if;
  end if;
  if p_id is null then
    insert into public.media_contents(school_id, created_by, title, media_type, status, document)
    values (p_school, auth.uid(), trim(p_title), 'game', p_status, jsonb_build_object('pasangan', p_pasangan)) returning id into v;
  else
    update public.media_contents set title = trim(p_title), status = p_status, document = jsonb_build_object('pasangan', p_pasangan)
    where id = p_id and media_type = 'game' returning id into v;
    if v is null then raise exception 'Game tidak ditemukan atau tidak diizinkan'; end if;
    delete from public.media_classes where media_id = v;
  end if;
  insert into public.media_classes(media_id, class_id) select v, k from unnest(p_kelas) k;
  return v;
end $$;

create function public.my_games(p_school uuid)
returns table(id uuid, title text, pasangan jsonb, best int, plays int)
language sql stable security definer set search_path = '' as $$
  select c.id, c.title, c.document->'pasangan', r.best, coalesce(r.plays, 0)
  from public.school_memberships s
  join public.media_classes mc on mc.class_id = s.class_id
  join public.media_contents c on c.id = mc.media_id and c.school_id = s.school_id
  left join public.game_results r on r.media_id = c.id and r.student_id = s.user_id
  where s.school_id = p_school and s.user_id = auth.uid() and s.role = 'student' and s.status = 'active'
    and c.media_type = 'game' and c.status = 'published'
  order by c.updated_at desc
$$;

-- Nilai = pasangan / (pasangan + salah tebak). Yang disimpan nilai terbaik.
create function public.submit_game(p_media uuid, p_salah int) returns int
language plpgsql security definer set search_path = '' as $$
declare v_class text; n int; v int;
begin
  select k.name, jsonb_array_length(c.document->'pasangan') into v_class, n
  from public.media_contents c
  join public.school_memberships s on s.school_id = c.school_id and s.user_id = auth.uid()
    and s.role = 'student' and s.status = 'active'
  join public.media_classes mc on mc.media_id = c.id and mc.class_id = s.class_id
  join public.classes k on k.id = s.class_id
  where c.id = p_media and c.media_type = 'game' and c.status = 'published';
  if v_class is null or coalesce(n, 0) < 2 then raise exception 'Game tidak tersedia'; end if;
  if p_salah is null or p_salah < 0 or p_salah > 10000 then raise exception 'Data permainan tidak sah'; end if;
  v := round(n * 100.0 / (n + p_salah));
  insert into public.game_results as r (media_id, student_id, class_name, best) values (p_media, auth.uid(), v_class, v)
  on conflict (media_id, student_id) do update
    set best = greatest(r.best, excluded.best), plays = r.plays + 1, class_name = excluded.class_name, updated_at = now();
  return v;
end $$;

create function public.game_scores(p_media uuid)
returns table(student_name text, class_name text, best int, plays int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(private.can_edit_media(p_media), false) then raise exception 'Tidak diizinkan'; end if;
  return query select p.full_name, r.class_name, r.best, r.plays from public.game_results r
    join public.profiles p on p.id = r.student_id where r.media_id = p_media order by r.class_name, p.full_name;
end $$;

-- Rekap: kuis + game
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
    where c.school_id = p_school and (v_admin or c.created_by = auth.uid()) and r.class_name = p_class;
end $$;

revoke all on function public.save_game(uuid,uuid,text,text,jsonb,uuid[]), public.my_games(uuid),
  public.submit_game(uuid,int), public.game_scores(uuid) from public, anon;
grant execute on function public.save_game(uuid,uuid,text,text,jsonb,uuid[]), public.my_games(uuid),
  public.submit_game(uuid,int), public.game_scores(uuid) to authenticated;
commit;
