-- Admin melihat seluruh sekolah; guru hanya kuis miliknya.
create or replace function public.dashboard(p_school uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_admin boolean := private.has_role(p_school, array['school_admin']); v jsonb;
begin
  if not (v_admin or private.has_role(p_school, array['teacher'])) then
    raise exception 'Tidak diizinkan';
  end if;
  with m as (
    select id, title, status from public.media_contents
    where school_id = p_school and media_type = 'quiz' and (v_admin or created_by = auth.uid())
  ), a as (
    select t.student_name, t.score, t.max_score, t.submitted_at, m.title
    from public.quiz_attempts t join m on m.id = t.media_id
    where t.submitted_at is not null
  )
  select jsonb_build_object(
    'kuis', (select count(*) from m),
    'terbit', (select count(*) from m where status = 'published'),
    'pengerjaan', (select count(*) from a),
    'rata', (select round(avg(score / nullif(max_score, 0) * 100)) from a),
    'terbaru', coalesce((select jsonb_agg(to_jsonb(x) order by x.submitted_at desc)
      from (select * from a order by submitted_at desc limit 5) x), '[]'::jsonb)
  ) into v;
  return v;
end $$;
revoke all on function public.dashboard(uuid) from public, anon;
grant execute on function public.dashboard(uuid) to authenticated;
