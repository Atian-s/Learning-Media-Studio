-- Jalankan SETELAH admin mendaftar di aplikasi. Ganti nama, KODE (huruf besar), dan email.
with s as (
  insert into public.schools(name, code) values ('SMP Contoh', 'SMPCONTOH-7K2') returning id
)
insert into public.school_memberships(school_id, user_id, role, status)
select s.id, u.id, 'school_admin', 'active' from s, auth.users u where u.email = 'admin@contoh.sch.id';
