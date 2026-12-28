begin;
create table public.classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 40),
  unique (school_id, name)
);
create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 40),
  unique (school_id, name), unique (id, school_id)
);
alter table public.classes enable row level security;
alter table public.subjects enable row level security;
revoke all on public.classes, public.subjects from anon, authenticated;
grant select, insert, delete on public.classes, public.subjects to authenticated;
create policy read on public.classes for select to authenticated using (private.has_role(school_id, array['school_admin','teacher']));
create policy add on public.classes for insert to authenticated with check (private.has_role(school_id, array['school_admin']));
create policy del on public.classes for delete to authenticated using (private.has_role(school_id, array['school_admin']));
create policy read on public.subjects for select to authenticated using (private.has_role(school_id, array['school_admin','teacher']));
create policy add on public.subjects for insert to authenticated with check (private.has_role(school_id, array['school_admin']));
create policy del on public.subjects for delete to authenticated using (private.has_role(school_id, array['school_admin']));

-- Mapel harus dari sekolah yang sama
alter table public.media_contents add column subject_id uuid,
  add foreign key (subject_id, school_id) references public.subjects(id, school_id) on delete set null (subject_id);

-- Tautan sekarang per kelas; tautan lama dihapus
delete from public.quiz_access;
alter table public.quiz_access
  add column class_id uuid not null references public.classes(id) on delete cascade,
  drop constraint quiz_access_pkey,
  add primary key (media_id, class_id);
alter table public.quiz_attempts add column class_name text;

drop function public.create_access_code(uuid);
create function public.create_access_code(p_media uuid, p_class uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
begin
  if not coalesce(private.can_edit_media(p_media), false) or not exists(
    select 1 from public.media_contents m join public.classes c on c.school_id = m.school_id
    where m.id = p_media and c.id = p_class and m.media_type = 'quiz' and m.status = 'published')
  then raise exception 'Tidak diizinkan atau kuis belum terbit'; end if;
  insert into public.quiz_access(media_id, class_id, code_hash, expires_at)
  values (p_media, p_class, encode(sha256(convert_to(v, 'UTF8')), 'hex'), now() + interval '7 days')
  on conflict (media_id, class_id) do update set code_hash = excluded.code_hash, expires_at = excluded.expires_at, used_count = 0;
  return v;
end $$;

create or replace function public.start_quiz(p_code text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_media uuid; v_class uuid; v_title text; v_snap jsonb; v_id uuid;
begin
  if length(trim(coalesce(p_name, ''))) not between 1 and 60 then raise exception 'Isi nama (maksimal 60 huruf)'; end if;
  update public.quiz_access a set used_count = used_count + 1
  from public.media_contents c
  where c.id = a.media_id and c.status = 'published'
    and a.code_hash = encode(sha256(convert_to(upper(trim(p_code)), 'UTF8')), 'hex')
    and a.expires_at > now() and a.used_count < 500
  returning a.media_id, a.class_id, c.title into v_media, v_class, v_title;
  if v_media is null then raise exception 'Kode tidak berlaku'; end if;

  select jsonb_agg(jsonb_build_object('text', q.question_text, 'points', q.points, 'options',
      (select jsonb_agg(jsonb_build_object('text', o.option_text, 'correct', o.is_correct) order by o.position)
       from public.quiz_options o where o.question_id = q.id)) order by q.position)
    into v_snap from public.quiz_questions q where q.media_id = v_media;

  insert into public.quiz_attempts(media_id, student_name, snapshot, class_name)
  values (v_media, trim(p_name), v_snap, (select name from public.classes where id = v_class)) returning id into v_id;

  return jsonb_build_object('attempt', v_id, 'title', v_title, 'questions',
    (select jsonb_agg(jsonb_build_object('text', q->>'text', 'options',
        (select jsonb_agg(o->>'text' order by m) from jsonb_array_elements(q->'options') with ordinality x(o, m))) order by n)
     from jsonb_array_elements(v_snap) with ordinality y(q, n)));
end $$;

drop function public.quiz_results(uuid);
create function public.quiz_results(p_media uuid)
returns table(student_name text, class_name text, score numeric, max_score numeric, submitted_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(private.can_edit_media(p_media), false) then raise exception 'Tidak diizinkan'; end if;
  return query select a.student_name, a.class_name, a.score::numeric, a.max_score::numeric, a.submitted_at
    from public.quiz_attempts a where a.media_id = p_media and a.submitted_at is not null
    order by a.class_name, a.student_name;
end $$;
revoke all on function public.create_access_code(uuid,uuid), public.quiz_results(uuid) from public, anon;
grant execute on function public.create_access_code(uuid,uuid), public.quiz_results(uuid) to authenticated;
commit;
