-- Jalankan SETELAH admin mendaftar di aplikasi. Ganti nama, KODE (huruf besar), dan email.
with s as (
  insert into public.schools(name, code) values ('SDN Jomin Timur I', 'JOTIM-01') returning id
)
insert into public.school_memberships(school_id, user_id, role, status)
select s.id, u.id, 'school_admin', 'active' from s, auth.users u where u.email = 'naatihbomz@gmail.com';
