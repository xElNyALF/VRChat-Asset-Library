-- Proyecto Enlace: instalación completa para el proyecto Supabase de VRChat Asset Library.
-- Ejecutar UNA SOLA VEZ en Dashboard > SQL Editor. Incluye la estructura base y los códigos rotativos.
-- Reejecutable para esta versión: tablas/funciones son IF NOT EXISTS/OR REPLACE; políticas y triggers se recrean.
-- No incluye claves, contraseñas ni service_role.

-- Proyecto Enlace: private family libraries for VRChat Asset Library.
-- Run this file in the Supabase SQL Editor for the project configured in the app.

create table if not exists public.family_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 40),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.family_members (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.family_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null default 'Miembro',
  role text not null check (role in ('owner','admin','editor','contributor','reader')),
  status text not null default 'active' check (status in ('active','removed')),
  joined_at timestamptz not null default now(),
  unique (family_id, user_id)
);

-- The first version intentionally allows one active family per account.
create unique index if not exists family_members_one_active_group_per_user
  on public.family_members(user_id) where status = 'active';
create index if not exists family_members_family_active_idx
  on public.family_members(family_id, joined_at) where status = 'active';

create table if not exists public.family_invites (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.family_groups(id) on delete cascade,
  invite_code text not null unique,
  role text not null default 'contributor' check (role in ('admin','editor','contributor','reader')),
  created_by uuid not null references auth.users(id) on delete restrict,
  expires_at timestamptz not null,
  max_uses integer not null default 9 check (max_uses between 1 and 9),
  used_count integer not null default 0 check (used_count >= 0),
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.family_items (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.family_groups(id) on delete cascade,
  item_type text not null check (item_type in ('asset','base')),
  source_item_key text not null,
  title text not null check (char_length(trim(title)) between 2 and 140),
  creator text not null default '',
  category text not null default '',
  source_url text,
  download_url text,
  payload jsonb not null default '{}'::jsonb,
  added_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (family_id, item_type, source_item_key)
);
create index if not exists family_items_family_created_idx
  on public.family_items(family_id, created_at desc);

create table if not exists public.family_activity (
  id bigint generated always as identity primary key,
  family_id uuid not null references public.family_groups(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  item_id uuid,
  item_title text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists family_activity_family_created_idx
  on public.family_activity(family_id, created_at desc);

create or replace function public.current_family_role(p_family_id uuid)
returns text
language sql stable security definer
set search_path = public, pg_temp
as $$
  select fm.role
  from public.family_members fm
  where fm.family_id = p_family_id
    and fm.user_id = auth.uid()
    and fm.status = 'active'
  limit 1;
$$;

create or replace function public.is_family_member(p_family_id uuid)
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.family_members fm
    where fm.family_id = p_family_id and fm.user_id = auth.uid() and fm.status = 'active'
  );
$$;

create or replace function public.create_family_group(p_name text)
returns uuid
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_family_id uuid;
  v_display_name text;
begin
  if v_user is null then raise exception 'Debes iniciar sesión.'; end if;
  if char_length(trim(coalesce(p_name,''))) not between 2 and 40 then raise exception 'El nombre debe tener entre 2 y 40 caracteres.'; end if;
  if exists (select 1 from public.family_members where user_id = v_user and status = 'active') then
    raise exception 'Esta cuenta ya pertenece a un grupo familiar.';
  end if;
  v_display_name := coalesce(nullif(auth.jwt() -> 'user_metadata' ->> 'display_name',''), split_part(coalesce(auth.jwt() ->> 'email','Miembro'),'@',1));
  insert into public.family_groups(name, created_by) values (trim(p_name), v_user) returning id into v_family_id;
  insert into public.family_members(family_id,user_id,display_name,role)
    values (v_family_id,v_user,left(v_display_name,60),'owner');
  insert into public.family_activity(family_id,actor_id,action,item_title)
    values (v_family_id,v_user,'group_created',trim(p_name));
  return v_family_id;
end;
$$;

create or replace function public.create_family_invite(p_role text default 'contributor', p_expires_in_days integer default 7)
returns text
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_family_id uuid;
  v_code text;
  v_role text := coalesce(p_role,'contributor');
begin
  select fm.family_id into v_family_id from public.family_members fm
    where fm.user_id = auth.uid() and fm.status = 'active' and fm.role in ('owner','admin') limit 1;
  if v_family_id is null then raise exception 'Solo el propietario o un administrador puede invitar miembros.'; end if;
  if v_role not in ('admin','editor','contributor','reader') then raise exception 'El rol de invitación no es válido.'; end if;
  if (select count(*) from public.family_members where family_id = v_family_id and status = 'active') >= 10 then
    raise exception 'El grupo ya alcanzó el límite de 10 miembros.';
  end if;
  v_code := 'ENLACE-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,24));
  insert into public.family_invites(family_id,invite_code,role,created_by,expires_at,max_uses)
    values (v_family_id,v_code,v_role,auth.uid(),now() + make_interval(days => greatest(1,least(coalesce(p_expires_in_days,7),30))),9);
  return v_code;
end;
$$;

create or replace function public.accept_family_invite(p_code text)
returns uuid
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_invite public.family_invites%rowtype;
  v_user uuid := auth.uid();
  v_display_name text;
  v_count integer;
begin
  if v_user is null then raise exception 'Debes iniciar sesión.'; end if;
  select * into v_invite from public.family_invites
    where invite_code = upper(trim(p_code)) and revoked_at is null and expires_at > now()
    for update;
  if not found then raise exception 'La invitación no existe, ha caducado o fue revocada.'; end if;
  if v_invite.used_count >= v_invite.max_uses then raise exception 'La invitación alcanzó su límite de usos.'; end if;
  -- Serialize joins across different invite codes so concurrent requests cannot exceed 10 members.
  perform 1 from public.family_groups where id = v_invite.family_id for update;
  if exists (select 1 from public.family_members where user_id = v_user and status = 'active') then
    raise exception 'Tu cuenta ya pertenece a un grupo familiar.';
  end if;
  select count(*) into v_count from public.family_members where family_id = v_invite.family_id and status = 'active';
  if v_count >= 10 then raise exception 'El grupo ya alcanzó el límite de 10 miembros.'; end if;
  v_display_name := coalesce(nullif(auth.jwt() -> 'user_metadata' ->> 'display_name',''), split_part(coalesce(auth.jwt() ->> 'email','Miembro'),'@',1));
  insert into public.family_members(family_id,user_id,display_name,role)
    values (v_invite.family_id,v_user,left(v_display_name,60),v_invite.role);
  update public.family_invites set used_count = used_count + 1 where id = v_invite.id;
  insert into public.family_activity(family_id,actor_id,action,item_title)
    values (v_invite.family_id,v_user,'member_joined',left(v_display_name,60));
  return v_invite.family_id;
end;
$$;

create or replace function public.publish_family_items(p_items jsonb)
returns integer
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_family_id uuid;
  v_role text;
  v_item jsonb;
  v_inserted integer := 0;
  v_rows integer := 0;
  v_type text;
  v_title text;
  v_source_key text;
  v_source_url text;
  v_download_url text;
  v_payload jsonb;
  v_compatible_bases jsonb;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión.'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 500 then
    raise exception 'Debes enviar entre 1 y 500 elementos.';
  end if;
  select fm.family_id, fm.role into v_family_id, v_role
    from public.family_members fm where fm.user_id = auth.uid() and fm.status = 'active' limit 1;
  if v_family_id is null or v_role not in ('owner','admin','editor','contributor') then
    raise exception 'Tu rol no permite publicar elementos en este grupo.';
  end if;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_type := v_item ->> 'item_type';
    v_title := trim(coalesce(v_item ->> 'title',''));
    if v_type not in ('asset','base') then raise exception 'Tipo de contenido no válido.'; end if;
    if char_length(v_title) not between 2 and 140 then raise exception 'El nombre de uno de los elementos no es válido.'; end if;
    v_source_key := coalesce(v_item ->> 'source_item_key','');
    if char_length(v_source_key) not between 3 and 120 or v_source_key !~ ('^' || auth.uid()::text || ':' || v_type || ':[1-9][0-9]*$') then
      raise exception 'Identificador de origen no válido.';
    end if;
    v_source_url := nullif(trim(v_item ->> 'source_url'),'');
    v_download_url := nullif(trim(v_item ->> 'download_url'),'');
    if v_source_url is not null and (char_length(v_source_url) > 2048 or v_source_url !~* '^https?://[^[:space:]]+$') then
      raise exception 'El enlace de origen debe ser HTTP o HTTPS.';
    end if;
    if v_download_url is not null and (char_length(v_download_url) > 2048 or v_download_url !~* '^https?://[^[:space:]]+$') then
      raise exception 'El enlace de descarga debe ser HTTP o HTTPS.';
    end if;
    if v_item ? 'payload' and jsonb_typeof(v_item -> 'payload') <> 'object' then raise exception 'Los metadatos del elemento no son válidos.'; end if;
    v_payload := jsonb_build_object(
      'originalTitle', left(coalesce(v_item -> 'payload' ->> 'originalTitle',''),500),
      'description', left(coalesce(v_item -> 'payload' ->> 'description',''),6000),
      'format', left(coalesce(v_item -> 'payload' ->> 'format',''),500),
      'priceType', left(coalesce(v_item -> 'payload' ->> 'priceType',''),100),
      'priceLabel', left(coalesce(v_item -> 'payload' ->> 'priceLabel',''),300),
      'notes', left(coalesce(v_item -> 'payload' ->> 'notes',''),6000)
    );
    v_compatible_bases := '[]'::jsonb;
    if jsonb_typeof(v_item -> 'payload' -> 'compatibleBases') = 'array' then
      select coalesce(jsonb_agg(left(base_name,140)), '[]'::jsonb) into v_compatible_bases
        from (select value as base_name from jsonb_array_elements_text(v_item -> 'payload' -> 'compatibleBases') with ordinality as bases(value,ordinality) order by ordinality limit 80) as limited_bases;
    end if;
    v_payload := v_payload || jsonb_build_object('compatibleBases',v_compatible_bases);
    insert into public.family_items(family_id,item_type,source_item_key,title,creator,category,source_url,download_url,payload,added_by)
      values (
        v_family_id, v_type, v_source_key, v_title,
        left(coalesce(v_item ->> 'creator',''),100), left(coalesce(v_item ->> 'category',''),80),
        v_source_url, v_download_url, v_payload, auth.uid()
      ) on conflict (family_id,item_type,source_item_key) do update set
        title = excluded.title, creator = excluded.creator, category = excluded.category,
        source_url = excluded.source_url, download_url = excluded.download_url,
        payload = excluded.payload, updated_at = now();
    get diagnostics v_rows = row_count;
    v_inserted := v_inserted + v_rows;
  end loop;
  return v_inserted;
end;
$$;

create or replace function public.update_family_member_role(p_user_id uuid, p_role text)
returns void
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_family_id uuid;
  v_actor_role text;
  v_target_role text;
begin
  if p_role not in ('admin','editor','contributor','reader') then raise exception 'El rol seleccionado no es válido.'; end if;
  select fm.family_id, fm.role into v_family_id, v_actor_role
    from public.family_members fm where fm.user_id = auth.uid() and fm.status = 'active' limit 1;
  if v_family_id is null or v_actor_role not in ('owner','admin') then raise exception 'No tienes permiso para cambiar roles.'; end if;
  select fm.role into v_target_role from public.family_members fm
    where fm.family_id = v_family_id and fm.user_id = p_user_id and fm.status = 'active' for update;
  if not found then raise exception 'El miembro no pertenece a este grupo.'; end if;
  if v_target_role = 'owner' then raise exception 'No se puede modificar el rol del propietario.'; end if;
  update public.family_members set role = p_role where family_id = v_family_id and user_id = p_user_id;
  insert into public.family_activity(family_id,actor_id,action,item_title)
    values (v_family_id,auth.uid(),'member_role_changed',p_role);
end;
$$;

create or replace function public.record_family_member_exit()
returns trigger
language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  if exists (select 1 from public.family_groups where id = old.family_id) then
    insert into public.family_activity(family_id,actor_id,action,item_title)
      values (old.family_id,auth.uid(),case when old.user_id = auth.uid() then 'member_left' else 'member_removed' end,old.display_name);
  end if;
  return old;
end;
$$;

drop trigger if exists family_member_exit_trigger on public.family_members;
create trigger family_member_exit_trigger
  after delete on public.family_members
  for each row execute function public.record_family_member_exit();

create or replace function public.record_family_item_activity()
returns trigger
language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.family_activity(family_id,actor_id,action,item_id,item_title)
      values (new.family_id,new.added_by,'item_added',new.id,new.title);
    return new;
  elsif tg_op = 'UPDATE' then
    insert into public.family_activity(family_id,actor_id,action,item_id,item_title)
      values (new.family_id,new.added_by,'item_updated',new.id,new.title);
    return new;
  elsif tg_op = 'DELETE' then
    if exists (select 1 from public.family_groups where id = old.family_id) then
      insert into public.family_activity(family_id,actor_id,action,item_id,item_title)
        values (old.family_id,auth.uid(),'item_removed',old.id,old.title);
    end if;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists family_item_activity_trigger on public.family_items;
create trigger family_item_activity_trigger
  after insert or update or delete on public.family_items
  for each row execute function public.record_family_item_activity();

alter table public.family_groups enable row level security;
alter table public.family_members enable row level security;
alter table public.family_invites enable row level security;
alter table public.family_items enable row level security;
alter table public.family_activity enable row level security;

drop policy if exists family_groups_read_member on public.family_groups;
create policy family_groups_read_member on public.family_groups for select to authenticated
  using (public.is_family_member(id));
drop policy if exists family_groups_update_admin on public.family_groups;
create policy family_groups_update_admin on public.family_groups for update to authenticated
  using (public.current_family_role(id) in ('owner','admin'))
  with check (public.current_family_role(id) in ('owner','admin'));
drop policy if exists family_groups_delete_owner on public.family_groups;
create policy family_groups_delete_owner on public.family_groups for delete to authenticated
  using (public.current_family_role(id) = 'owner');

-- Member rows are only visible inside the same private family. Creation/join is RPC-only.
drop policy if exists family_members_read_member on public.family_members;
create policy family_members_read_member on public.family_members for select to authenticated
  using (public.is_family_member(family_id));
drop policy if exists family_members_update_admin on public.family_members;
drop policy if exists family_members_delete_self_or_admin on public.family_members;
create policy family_members_delete_self_or_admin on public.family_members for delete to authenticated
  using ((user_id = auth.uid() and role <> 'owner') or (public.current_family_role(family_id) in ('owner','admin') and role <> 'owner'));

-- Invite tokens are intentionally not directly readable by normal members.
drop policy if exists family_invites_manage_admin on public.family_invites;
create policy family_invites_manage_admin on public.family_invites for all to authenticated
  using (public.current_family_role(family_id) in ('owner','admin'))
  with check (public.current_family_role(family_id) in ('owner','admin'));

-- All active members may read the shared catalog. Contributor+ may publish items.
drop policy if exists family_items_read_member on public.family_items;
create policy family_items_read_member on public.family_items for select to authenticated
  using (public.is_family_member(family_id));
drop policy if exists family_items_insert_contributor on public.family_items;
drop policy if exists family_items_update_editor on public.family_items;
create policy family_items_update_editor on public.family_items for update to authenticated
  using (public.current_family_role(family_id) in ('owner','admin','editor'))
  with check (public.current_family_role(family_id) in ('owner','admin','editor'));
drop policy if exists family_items_delete_editor_or_author on public.family_items;
create policy family_items_delete_editor_or_author on public.family_items for delete to authenticated
  using (public.current_family_role(family_id) in ('owner','admin','editor') or (added_by = auth.uid() and public.current_family_role(family_id) = 'contributor'));

drop policy if exists family_activity_read_member on public.family_activity;
create policy family_activity_read_member on public.family_activity for select to authenticated
  using (public.is_family_member(family_id));

revoke all on public.family_groups, public.family_members, public.family_invites, public.family_items, public.family_activity from anon;
grant select, delete on public.family_groups to authenticated;
revoke update on public.family_groups from authenticated;
grant update (name, updated_at) on public.family_groups to authenticated;
grant select, delete on public.family_members to authenticated;
grant select, delete on public.family_items to authenticated;
revoke update on public.family_items from authenticated;
grant update (title, creator, category, source_url, download_url, payload, updated_at) on public.family_items to authenticated;
grant select on public.family_activity to authenticated;
revoke all on function public.create_family_group(text) from public, anon;
revoke all on function public.create_family_invite(text, integer) from public, anon;
revoke all on function public.accept_family_invite(text) from public, anon;
revoke all on function public.publish_family_items(jsonb) from public, anon;
revoke all on function public.update_family_member_role(uuid, text) from public, anon;
revoke all on function public.current_family_role(uuid) from public, anon;
revoke all on function public.is_family_member(uuid) from public, anon;
grant execute on function public.create_family_group(text) to authenticated;
grant execute on function public.create_family_invite(text, integer) to authenticated;
grant execute on function public.accept_family_invite(text) to authenticated;
grant execute on function public.publish_family_items(jsonb) to authenticated;
grant execute on function public.update_family_member_role(uuid, text) to authenticated;
grant execute on function public.current_family_role(uuid) to authenticated;
grant execute on function public.is_family_member(uuid) to authenticated;

-- Proyecto Enlace: one-minute rotating invitation codes.
-- Run this migration after 20261223060000_project_enlace.sql.
-- Existing group memberships are persistent and are not affected by rotation.

create or replace function public.rotate_family_invite(p_role text default 'contributor')
returns text
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_family_id uuid;
  v_code text;
  v_role text := coalesce(p_role,'contributor');
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión.'; end if;
  if v_role not in ('admin','editor','contributor','reader') then raise exception 'El rol de invitación no es válido.'; end if;

  select fm.family_id into v_family_id
    from public.family_members fm
    where fm.user_id = auth.uid() and fm.status = 'active' and fm.role in ('owner','admin')
    limit 1;
  if v_family_id is null then raise exception 'Solo el propietario o un administrador puede generar el código.'; end if;

  -- Serialize invite rotations and joins so the 10-member cap stays consistent.
  perform 1 from public.family_groups where id = v_family_id for update;
  if (select count(*) from public.family_members where family_id = v_family_id and status = 'active') >= 10 then
    raise exception 'El grupo ya alcanzó el límite de 10 miembros.';
  end if;

  -- The previous code stops working as soon as a new one is issued.
  update public.family_invites
    set revoked_at = now()
    where family_id = v_family_id and revoked_at is null;

  v_code := 'ENLACE-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,24));
  insert into public.family_invites(family_id,invite_code,role,created_by,expires_at,max_uses)
    values (v_family_id,v_code,v_role,auth.uid(),now() + interval '65 seconds',9);
  return v_code;
end;
$$;

revoke all on function public.rotate_family_invite(text) from public, anon;
grant execute on function public.rotate_family_invite(text) to authenticated;


-- Use the same lock order as rotate_family_invite (family first, then invite)
-- to avoid a deadlock if someone joins while the owner rotates the token.
create or replace function public.accept_family_invite(p_code text)
returns uuid
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_invite public.family_invites%rowtype;
  v_user uuid := auth.uid();
  v_display_name text;
  v_count integer;
begin
  if v_user is null then raise exception 'Debes iniciar sesión.'; end if;

  select * into v_invite from public.family_invites
    where invite_code = upper(trim(p_code)) and revoked_at is null and expires_at > now();
  if not found then raise exception 'El código no existe, ha caducado o ya se renovó.'; end if;

  perform 1 from public.family_groups where id = v_invite.family_id for update;
  select * into v_invite from public.family_invites
    where id = v_invite.id and revoked_at is null and expires_at > now()
    for update;
  if not found then raise exception 'El código acaba de renovarse. Usa el código actual.'; end if;
  if v_invite.used_count >= v_invite.max_uses then raise exception 'El código alcanzó su límite de usos.'; end if;
  if exists (select 1 from public.family_members where user_id = v_user and status = 'active') then
    raise exception 'Tu cuenta ya pertenece a un grupo familiar.';
  end if;
  select count(*) into v_count from public.family_members where family_id = v_invite.family_id and status = 'active';
  if v_count >= 10 then raise exception 'El grupo ya alcanzó el límite de 10 miembros.'; end if;
  v_display_name := coalesce(nullif(auth.jwt() -> 'user_metadata' ->> 'display_name',''), split_part(coalesce(auth.jwt() ->> 'email','Miembro'),'@',1));
  insert into public.family_members(family_id,user_id,display_name,role)
    values (v_invite.family_id,v_user,left(v_display_name,60),v_invite.role);
  update public.family_invites set used_count = used_count + 1 where id = v_invite.id;
  insert into public.family_activity(family_id,actor_id,action,item_title)
    values (v_invite.family_id,v_user,'member_joined',left(v_display_name,60));
  return v_invite.family_id;
end;
$$;

revoke all on function public.accept_family_invite(text) from public, anon;
grant execute on function public.accept_family_invite(text) to authenticated;
