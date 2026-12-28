-- Rekap nilai satu kelas. Admin: semua kuis; guru: kuis miliknya. Jalankan SEKALI, setelah 012.
begin;
create function public.class_recap(p_school uuid, p_class text)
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
    group by 1, c.id, c.title;
end $$;
revoke all on function public.class_recap(uuid,text) from public, anon;
grant execute on function public.class_recap(uuid,text) to authenticated;
commit;
