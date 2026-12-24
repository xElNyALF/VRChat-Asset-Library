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
