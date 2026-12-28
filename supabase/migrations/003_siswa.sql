begin;
create table public.quiz_access (
  media_id uuid primary key references public.media_contents(id) on delete cascade,
  code_hash text not null unique,
  expires_at timestamptz not null,
  used_count int not null default 0
);
create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  media_id uuid not null references public.media_contents(id) on delete cascade,
  student_name text not null,
  snapshot jsonb not null, -- salinan soal + kunci; hanya dibaca server
  score numeric(8,2),
  max_score numeric(8,2),
  started_at timestamptz not null default now(),
  submitted_at timestamptz
);
create index on public.quiz_attempts(media_id);
-- Tanpa policy dan tanpa grant: hanya lewat fungsi di bawah
alter table public.quiz_access enable row level security;
alter table public.quiz_attempts enable row level security;
revoke all on public.quiz_access, public.quiz_attempts from anon, authenticated;

create function public.create_access_code(p_media uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
begin
  if not coalesce(private.can_edit_media(p_media), false) or not exists(
    select 1 from public.media_contents where id = p_media and media_type = 'quiz' and status = 'published')
  then raise exception 'Tidak diizinkan atau kuis belum terbit'; end if;
  insert into public.quiz_access(media_id, code_hash, expires_at)
  values (p_media, encode(sha256(convert_to(v, 'UTF8')), 'hex'), now() + interval '7 days')
  on conflict (media_id) do update set code_hash = excluded.code_hash, expires_at = excluded.expires_at, used_count = 0;
  return v;
end $$;

create function public.start_quiz(p_code text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_media uuid; v_title text; v_snap jsonb; v_id uuid;
begin
  if length(trim(coalesce(p_name, ''))) not between 1 and 60 then raise exception 'Isi nama (maksimal 60 huruf)'; end if;
  update public.quiz_access a set used_count = used_count + 1
  from public.media_contents c
  where c.id = a.media_id and c.status = 'published'
    and a.code_hash = encode(sha256(convert_to(upper(trim(p_code)), 'UTF8')), 'hex')
    and a.expires_at > now() and a.used_count < 500
  returning a.media_id, c.title into v_media, v_title;
  if v_media is null then raise exception 'Kode tidak berlaku'; end if;

  select jsonb_agg(jsonb_build_object('text', q.question_text, 'points', q.points, 'options',
      (select jsonb_agg(jsonb_build_object('text', o.option_text, 'correct', o.is_correct) order by o.position)
       from public.quiz_options o where o.question_id = q.id)) order by q.position)
    into v_snap from public.quiz_questions q where q.media_id = v_media;

  insert into public.quiz_attempts(media_id, student_name, snapshot)
  values (v_media, trim(p_name), v_snap) returning id into v_id;

  return jsonb_build_object('attempt', v_id, 'title', v_title, 'questions',
    (select jsonb_agg(jsonb_build_object('text', q->>'text', 'options',
        (select jsonb_agg(o->>'text' order by m) from jsonb_array_elements(q->'options') with ordinality x(o, m))) order by n)
     from jsonb_array_elements(v_snap) with ordinality y(q, n)));
end $$;

create function public.submit_quiz(p_attempt uuid, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_snap jsonb; q jsonb; i int := 0; v_score numeric := 0; v_max numeric := 0;
begin
  select snapshot into v_snap from public.quiz_attempts
  where id = p_attempt and submitted_at is null and started_at > now() - interval '3 hours' for update;
  if v_snap is null then raise exception 'Sesi habis atau jawaban sudah dikirim'; end if;
  for q in select * from jsonb_array_elements(v_snap) loop
    v_max := v_max + (q->>'points')::numeric;
    if coalesce((q->'options'->((p_answers->>i)::int)->>'correct')::boolean, false) then
      v_score := v_score + (q->>'points')::numeric;
    end if;
    i := i + 1;
  end loop;
  update public.quiz_attempts set score = v_score, max_score = v_max, submitted_at = now() where id = p_attempt;
  return jsonb_build_object('score', v_score, 'max', v_max);
end $$;

create function public.quiz_results(p_media uuid)
returns table(student_name text, score numeric, max_score numeric, submitted_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(private.can_edit_media(p_media), false) then raise exception 'Tidak diizinkan'; end if;
  return query select a.student_name, a.score::numeric, a.max_score::numeric, a.submitted_at
    from public.quiz_attempts a where a.media_id = p_media and a.submitted_at is not null
    order by a.submitted_at desc;
end $$;

revoke all on function public.create_access_code(uuid), public.start_quiz(text,text),
  public.submit_quiz(uuid,jsonb), public.quiz_results(uuid) from public, anon, authenticated;
grant execute on function public.start_quiz(text,text), public.submit_quiz(uuid,jsonb) to anon, authenticated;
grant execute on function public.create_access_code(uuid), public.quiz_results(uuid) to authenticated;
commit;
