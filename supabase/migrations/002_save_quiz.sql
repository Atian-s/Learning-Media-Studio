-- Simpan kuis dalam satu transaksi. security invoker: RLS tetap berlaku.
create or replace function public.save_quiz(p_id uuid, p_school uuid, p_title text, p_status text, p_questions jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v uuid; q jsonb; o jsonb; v_q uuid; i int := 0; j int;
begin
  if trim(p_title) = '' then raise exception 'Judul wajib diisi'; end if;
  if p_status = 'published' then
    if jsonb_array_length(p_questions) = 0 then raise exception 'Tambahkan minimal satu soal'; end if;
    for q in select * from jsonb_array_elements(p_questions) loop
      if trim(q->>'text') = ''
        or jsonb_array_length(q->'options') < 2
        or exists(select 1 from jsonb_array_elements(q->'options') x where trim(x->>'text') = '')
        or (select count(*) from jsonb_array_elements(q->'options') x where (x->>'correct')::boolean) <> 1
      then raise exception 'Lengkapi teks soal, pilihan, dan satu jawaban benar'; end if;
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
    insert into public.quiz_questions(media_id, question_text, question_type, position)
    values (v, q->>'text', q->>'type', i) returning id into v_q;
    for o in select * from jsonb_array_elements(q->'options') loop
      j := j + 1;
      insert into public.quiz_options(question_id, option_text, position, is_correct)
      values (v_q, o->>'text', j, (o->>'correct')::boolean);
    end loop;
  end loop;
  return v;
end $$;
revoke all on function public.save_quiz(uuid,uuid,text,text,jsonb) from public, anon;
grant execute on function public.save_quiz(uuid,uuid,text,text,jsonb) to authenticated;
