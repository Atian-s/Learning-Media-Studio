-- Soal menjodohkan. Jalankan SEKALI, setelah 009.
begin;
alter table public.quiz_options add column match_text text;

-- Bentuk soal yang aman dikirim ke siswa: tanpa kunci; pilihan pasangan diacak
create function private.tampilan(p_snap jsonb) returns jsonb language sql volatile set search_path = '' as $$
  select jsonb_agg(jsonb_build_object('type', q->>'type', 'text', q->>'text', 'image', q->>'image',
    'options', case when q->>'type' = 'short_answer' then '[]'::jsonb
      else (select jsonb_agg(o->>'text' order by m) from jsonb_array_elements(q->'options') with ordinality x(o, m)) end,
    'choices', case when q->>'type' = 'matching'
      then (select jsonb_agg(c order by random()) from (select distinct trim(o->>'match') as c from jsonb_array_elements(q->'options') o) d) end
  ) order by n)
  from jsonb_array_elements(p_snap) with ordinality y(q, n)
$$;
revoke all on function private.tampilan(jsonb) from public;

create or replace function public.save_quiz(p_id uuid, p_school uuid, p_title text, p_status text, p_questions jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v uuid; q jsonb; o jsonb; v_q uuid; i int := 0; j int;
begin
  if trim(p_title) = '' then raise exception 'Judul wajib diisi'; end if;
  if p_status = 'published' then
    if jsonb_array_length(p_questions) = 0 then raise exception 'Tambahkan minimal satu soal'; end if;
    for q in select * from jsonb_array_elements(p_questions) loop
      if trim(q->>'text') = ''
        or exists(select 1 from jsonb_array_elements(q->'options') x where trim(x->>'text') = '')
        or (case when q->>'type' = 'short_answer' then jsonb_array_length(q->'options') < 1
            when q->>'type' = 'matching' then jsonb_array_length(q->'options') not between 2 and 6
              or exists(select 1 from jsonb_array_elements(q->'options') x where trim(coalesce(x->>'match', '')) = '')
              or (select count(distinct private.norm(x->>'match')) from jsonb_array_elements(q->'options') x) < 2
            else jsonb_array_length(q->'options') < 2
              or (select count(*) from jsonb_array_elements(q->'options') x where (x->>'correct')::boolean) <> 1 end)
      then raise exception 'Lengkapi teks soal dan jawabannya. Menjodohkan perlu 2-6 pasangan lengkap dengan minimal dua jawaban berbeda'; end if;
    end loop;
  end if;

  if p_id is null then
    insert into public.media_contents(school_id, created_by, title, media_type, status)
    values (p_school, auth.uid(), trim(p_title), 'quiz', p_status) returning id into v;
  else
    update public.media_contents set title = trim(p_title), status = p_status
    where id = p_id and media_type = 'quiz' returning id into v;
    if v is null then raise exception 'Kuis tidak ditemukan atau tidak diizinkan'; end if;
    delete from public.quiz_questions where media_id = v;
  end if;

  for q in select * from jsonb_array_elements(p_questions) loop
    i := i + 1; j := 0;
    insert into public.quiz_questions(media_id, question_text, question_type, position, image_path)
    values (v, q->>'text', q->>'type', i, q->>'image') returning id into v_q;
    for o in select * from jsonb_array_elements(q->'options') loop
      j := j + 1;
      insert into public.quiz_options(question_id, option_text, position, is_correct, match_text)
      values (v_q, o->>'text', j, (o->>'correct')::boolean, o->>'match');
    end loop;
  end loop;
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

  select jsonb_agg(jsonb_build_object('type', q.question_type, 'text', q.question_text, 'image', q.image_path, 'points', q.points, 'options',
      (select jsonb_agg(jsonb_build_object('text', o.option_text, 'correct', o.is_correct, 'match', o.match_text) order by o.position)
       from public.quiz_options o where o.question_id = q.id)) order by q.position)
    into v_snap from public.quiz_questions q where q.media_id = v_media;

  insert into public.quiz_attempts(media_id, student_name, snapshot, class_name)
  values (v_media, trim(p_name), v_snap, (select name from public.classes where id = v_class)) returning id into v_id;

  return jsonb_build_object('attempt', v_id, 'title', v_title, 'questions',
    private.tampilan(v_snap));
end $$;

create or replace function public.start_assigned(p_media uuid) returns jsonb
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

  select jsonb_agg(jsonb_build_object('type', q.question_type, 'text', q.question_text, 'image', q.image_path, 'points', q.points, 'options',
      (select jsonb_agg(jsonb_build_object('text', o.option_text, 'correct', o.is_correct, 'match', o.match_text) order by o.position)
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
    private.tampilan(v_snap));
end $$;

create or replace function public.submit_quiz(p_attempt uuid, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_snap jsonb; q jsonb; i int := 0; v_score numeric := 0; v_max numeric := 0;
begin
  select snapshot into v_snap from public.quiz_attempts
  where id = p_attempt and submitted_at is null and started_at > now() - interval '3 hours' for update;
  if v_snap is null then raise exception 'Sesi habis atau jawaban sudah dikirim'; end if;
  for q in select * from jsonb_array_elements(v_snap) loop
    v_max := v_max + (q->>'points')::numeric;
    if (case when q->>'type' = 'short_answer' then
        private.norm(p_answers->>i) <> '' and exists(select 1 from jsonb_array_elements(q->'options') o
          where private.norm(o->>'text') = private.norm(p_answers->>i))
      when q->>'type' = 'matching' then not exists(
        select 1 from jsonb_array_elements(q->'options') with ordinality x(o, m)
        where private.norm(p_answers->i->>(m::int - 1)) <> private.norm(o->>'match'))
      else coalesce((q->'options'->((p_answers->>i)::int)->>'correct')::boolean, false) end) then
      v_score := v_score + (q->>'points')::numeric;
    end if;
    i := i + 1;
  end loop;
  update public.quiz_attempts set score = v_score, max_score = v_max, submitted_at = now() where id = p_attempt;
  return jsonb_build_object('score', v_score, 'max', v_max);
end $$;
commit;
