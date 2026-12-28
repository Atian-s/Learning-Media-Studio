begin;
drop function public.quiz_results(uuid);
create function public.quiz_results(p_media uuid)
returns table(id uuid, akun boolean, student_name text, class_name text, score numeric, max_score numeric, submitted_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(private.can_edit_media(p_media), false) then raise exception 'Tidak diizinkan'; end if;
  return query select a.id, a.student_id is not null, a.student_name, a.class_name, a.score::numeric, a.max_score::numeric, a.submitted_at
    from public.quiz_attempts a where a.media_id = p_media and a.submitted_at is not null
    order by a.class_name, a.student_name;
end $$;

create function public.delete_attempt(p_attempt uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.quiz_attempts a where a.id = p_attempt and private.can_edit_media(a.media_id);
  if not found then raise exception 'Tidak diizinkan atau data sudah dihapus'; end if;
end $$;
revoke all on function public.quiz_results(uuid), public.delete_attempt(uuid) from public, anon;
grant execute on function public.quiz_results(uuid), public.delete_attempt(uuid) to authenticated;
commit;
