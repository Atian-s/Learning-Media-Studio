-- Admin mereset sandi siswa tanpa email. Jalankan SEKALI, setelah 010.
begin;
create function public.reset_sandi_siswa(p_membership uuid, p_sandi text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_user uuid; v_school uuid; v_nama text;
begin
  select user_id, school_id into v_user, v_school from public.school_memberships
  where id = p_membership and role = 'student';
  if v_user is null or not private.has_role(v_school, array['school_admin']) then raise exception 'Tidak diizinkan'; end if;
  -- Jangan sentuh akun yang juga punya peran atau sekolah lain
  if exists(select 1 from public.school_memberships where user_id = v_user and id <> p_membership)
    or exists(select 1 from public.profiles where id = v_user and platform_role <> 'user')
  then raise exception 'Akun ini tidak bisa direset dari sini'; end if;
  select raw_user_meta_data->>'username' into v_nama from auth.users where id = v_user;
  if v_nama is null then raise exception 'Siswa ini memakai email. Gunakan "Lupa kata sandi".'; end if;
  if length(coalesce(p_sandi, '')) not between 8 and 72 then raise exception 'Kata sandi 8 sampai 72 karakter'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_sandi, extensions.gen_salt('bf')), updated_at = now()
  where id = v_user;
  return v_nama;
end $$;
revoke all on function public.reset_sandi_siswa(uuid,text) from public, anon;
grant execute on function public.reset_sandi_siswa(uuid,text) to authenticated;
commit;
