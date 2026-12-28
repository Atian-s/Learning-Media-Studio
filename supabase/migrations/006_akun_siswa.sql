begin;
alter table public.classes add column code text not null unique
  default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
alter table public.school_memberships add column class_id uuid references public.classes(id) on delete set null;
alter table public.quiz_attempts add column student_id uuid references public.profiles(id) on delete set null;
create unique index on public.quiz_attempts(media_id, student_id) where student_id is not null;

create function public.join_class(p_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare c record;
begin
  if auth.uid() is null then raise exception 'Harus masuk dahulu'; end if;
  select id, school_id into c from public.classes where code = upper(trim(p_code));
  if c.id is null then raise exception 'Kode kelas tidak ditemukan'; end if;
  insert into public.school_memberships as m (school_id, user_id, role, class_id)
  values (c.school_id, auth.uid(), 'student', c.id)
  on conflict (school_id, user_id) do update set class_id = excluded.class_id, status = 'pending'
    where m.role = 'student' and (m.status in ('pending','rejected') or m.class_id is null);
  if not found then raise exception 'Akun ini sudah terdaftar di sekolah tersebut'; end if;
end $$;

-- Tugas = kuis terbit yang punya tautan aktif untuk kelas siswa
create function public.my_quizzes(p_school uuid)
returns table(media_id uuid, title text, score numeric, max_score numeric, done boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, c.title, t.score::numeric, t.max_score::numeric, t.submitted_at is not null
  from public.school_memberships s
  join public.quiz_access a on a.class_id = s.class_id and a.expires_at > now()
  join public.media_contents c on c.id = a.media_id and c.status = 'published' and c.school_id = s.school_id
  left join public.quiz_attempts t on t.media_id = c.id and t.student_id = s.user_id
  where s.school_id = p_school and s.user_id = auth.uid() and s.role = 'student' and s.status = 'active'
  order by c.title
$$;

-- Satu kali pengerjaan per akun; sesi yang belum dikirim dilanjutkan
create function public.start_assigned(p_media uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_class text; v_title text; v_name text; v_snap jsonb; v_id uuid;
begin
  select k.name, c.title into v_class, v_title
  from public.media_contents c
  join public.school_memberships s on s.school_id = c.school_id and s.user_id = auth.uid()
    and s.role = 'student' and s.status = 'active'
  join public.quiz_access a on a.media_id = c.id and a.class_id = s.class_id and a.expires_at > now()
  join public.classes k on k.id = s.class_id
  where c.id = p_media and c.status = 'published';
  if v_title is null then raise exception 'Kuis tidak tersedia'; end if;

  delete from public.quiz_attempts where media_id = p_media and student_id = auth.uid()
    and submitted_at is null and started_at <= now() - interval '3 hours';

  select jsonb_agg(jsonb_build_object('text', q.question_text, 'points', q.points, 'options',
      (select jsonb_agg(jsonb_build_object('text', o.option_text, 'correct', o.is_correct) order by o.position)
       from public.quiz_options o where o.question_id = q.id)) order by q.position)
    into v_snap from public.quiz_questions q where q.media_id = p_media;
  select coalesce(nullif(trim(full_name), ''), 'Siswa') into v_name from public.profiles where id = auth.uid();

  insert into public.quiz_attempts(media_id, student_id, student_name, class_name, snapshot)
  values (p_media, auth.uid(), v_name, v_class, v_snap)
  on conflict (media_id, student_id) where student_id is not null do nothing;
  select id, snapshot into v_id, v_snap from public.quiz_attempts
  where media_id = p_media and student_id = auth.uid() and submitted_at is null;
  if v_id is null then raise exception 'Kuis ini sudah dikerjakan'; end if;

  return jsonb_build_object('attempt', v_id, 'title', v_title, 'questions',
    (select jsonb_agg(jsonb_build_object('text', q->>'text', 'options',
        (select jsonb_agg(o->>'text' order by m) from jsonb_array_elements(q->'options') with ordinality x(o, m))) order by n)
     from jsonb_array_elements(v_snap) with ordinality y(q, n)));
end $$;
revoke all on function public.join_class(text), public.my_quizzes(uuid), public.start_assigned(uuid) from public, anon;
grant execute on function public.join_class(text), public.my_quizzes(uuid), public.start_assigned(uuid) to authenticated;
commit;
