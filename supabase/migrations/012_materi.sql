-- Materi pembelajaran (teks + tautan) per kelas. Jalankan SEKALI, setelah 011.
begin;
create table public.media_classes (
  media_id uuid not null references public.media_contents(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  primary key (media_id, class_id)
);
alter table public.media_classes enable row level security;
revoke all on public.media_classes from anon, authenticated;
grant select, insert, delete on public.media_classes to authenticated;
create policy baca on public.media_classes for select to authenticated using (private.can_edit_media(media_id));
create policy hapus on public.media_classes for delete to authenticated using (private.can_edit_media(media_id));
create policy tambah on public.media_classes for insert to authenticated with check (
  private.can_edit_media(media_id) and exists(
    select 1 from public.media_contents m join public.classes c on c.school_id = m.school_id
    where m.id = media_id and c.id = class_id));

-- Hanya tautan https; cegah tautan berbahaya
alter table public.media_contents add constraint materi_aman check (
  media_type <> 'presentation' or (
    coalesce(document->>'tautan', '') ~ '^(https://[^[:space:]]+)?$'
    and length(coalesce(document->>'isi', '')) <= 20000));

create function public.save_materi(p_id uuid, p_school uuid, p_title text, p_status text, p_isi text, p_tautan text, p_kelas uuid[])
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v uuid; d jsonb := jsonb_build_object('isi', coalesce(p_isi, ''), 'tautan', trim(coalesce(p_tautan, '')));
begin
  if trim(p_title) = '' then raise exception 'Judul wajib diisi'; end if;
  if d->>'tautan' !~ '^(https://[^[:space:]]+)?$' then raise exception 'Tautan harus diawali https:// tanpa spasi'; end if;
  if p_status = 'published' then
    if trim(d->>'isi') = '' and d->>'tautan' = '' then raise exception 'Isi materi atau tautan'; end if;
    if coalesce(cardinality(p_kelas), 0) = 0 then raise exception 'Pilih minimal satu kelas'; end if;
  end if;
  if p_id is null then
    insert into public.media_contents(school_id, created_by, title, media_type, status, document)
    values (p_school, auth.uid(), trim(p_title), 'presentation', p_status, d) returning id into v;
  else
    update public.media_contents set title = trim(p_title), status = p_status, document = d
    where id = p_id and media_type = 'presentation' returning id into v;
    if v is null then raise exception 'Materi tidak ditemukan atau tidak diizinkan'; end if;
    delete from public.media_classes where media_id = v;
  end if;
  insert into public.media_classes(media_id, class_id) select v, k from unnest(p_kelas) k;
  return v;
end $$;

create function public.my_materials(p_school uuid)
returns table(id uuid, title text, isi text, tautan text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.title, c.document->>'isi', c.document->>'tautan'
  from public.school_memberships s
  join public.media_classes mc on mc.class_id = s.class_id
  join public.media_contents c on c.id = mc.media_id and c.school_id = s.school_id
  where s.school_id = p_school and s.user_id = auth.uid() and s.role = 'student' and s.status = 'active'
    and c.media_type = 'presentation' and c.status = 'published'
  order by c.updated_at desc
$$;
revoke all on function public.save_materi(uuid,uuid,text,text,text,text,uuid[]), public.my_materials(uuid) from public, anon;
grant execute on function public.save_materi(uuid,uuid,text,text,text,text,uuid[]), public.my_materials(uuid) to authenticated;
commit;
