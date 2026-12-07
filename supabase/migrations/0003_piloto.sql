-- =====================================================================
--  0003 · Piloto DeliTamal
--   1) Llamar al mesero / pedir la cuenta desde la mesa
--   2) Fotos de los platos (Supabase Storage, bucket "fotos")
--   3) Cuentas por rol: dueño, cocina, mesero
--  Correr DESPUÉS de 0002_restaurante.sql
-- =====================================================================

-- ---------- 1) Llamados desde la mesa ----------
create table llamados (
  id         uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references negocios on delete cascade,
  mesa_id    uuid references mesas on delete set null,
  mesa       text not null,
  tipo       text not null check (tipo in ('mesero', 'cuenta')),
  atendido   boolean not null default false,
  creado     timestamptz not null default now()
);
create index on llamados (negocio_id, creado desc);
alter table llamados enable row level security;
create policy "equipo ve"    on llamados for select using (es_miembro(negocio_id));
create policy "equipo edita" on llamados for update using (es_miembro(negocio_id));

-- El cliente llama desde el QR de su mesa. Si ya hay un llamado igual sin atender, no se repite.
create or replace function llamar_mesero(p_slug text, p_codigo text, p_tipo text default 'mesero')
returns text language plpgsql security definer set search_path = public as $$
declare n negocios; m mesas;
begin
  if p_tipo not in ('mesero', 'cuenta') then raise exception 'Tipo inválido'; end if;
  select * into n from negocios where slug = p_slug;
  if n.id is null then raise exception 'Negocio no encontrado'; end if;
  select * into m from mesas where codigo = p_codigo and negocio_id = n.id and activa;
  if m.id is null then raise exception 'Este QR no es válido. Pídele ayuda al mesero'; end if;
  if exists (select 1 from llamados where mesa_id = m.id and tipo = p_tipo and not atendido and creado > now() - interval '30 minutes') then
    return 'ya';   -- ya estaba llamado: no molestamos dos veces
  end if;
  insert into llamados (negocio_id, mesa_id, mesa, tipo) values (n.id, m.id, m.nombre, p_tipo);
  return 'ok';
end $$;
grant execute on function llamar_mesero to anon, authenticated;

-- ---------- 2) Fotos de los platos ----------
-- Bucket público para leer; solo el equipo del negocio sube/borra en su carpeta: fotos/<negocio_id>/archivo.jpg
insert into storage.buckets (id, name, public) values ('fotos', 'fotos', true) on conflict (id) do nothing;
create policy "fotos publicas" on storage.objects for select using (bucket_id = 'fotos');
create policy "equipo sube fotos" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and es_miembro(((storage.foldername(name))[1])::uuid));
create policy "equipo cambia fotos" on storage.objects for update to authenticated
  using (bucket_id = 'fotos' and es_miembro(((storage.foldername(name))[1])::uuid));
create policy "equipo borra fotos" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and es_miembro(((storage.foldername(name))[1])::uuid));

-- ---------- 3) Roles: dueño, cocina, mesero ----------
alter type rol_miembro add value if not exists 'cocina';
alter type rol_miembro add value if not exists 'mesero';

-- ¿el usuario actual es dueño de ese negocio?
create or replace function es_dueno(n uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from miembros where negocio_id = n and user_id = auth.uid() and rol = 'dueno');
$$;

-- Lo delicado solo lo hace el dueño: datos del negocio, mesas, categorías, borrar productos.
-- (Cocina y mesero sí pueden marcar pedidos y apagar lo que se acabó.)
drop policy "equipo edita" on negocios;
create policy "dueno edita" on negocios for update using (es_dueno(id));
drop policy "equipo edita" on mesas;
create policy "equipo ve"   on mesas for select using (es_miembro(negocio_id));
create policy "dueno edita" on mesas for all using (es_dueno(negocio_id)) with check (es_dueno(negocio_id));
drop policy "equipo edita" on categorias;
create policy "dueno edita" on categorias for all using (es_dueno(negocio_id)) with check (es_dueno(negocio_id));
drop policy "equipo edita" on productos;
create policy "equipo actualiza" on productos for update using (es_miembro(negocio_id));
create policy "dueno crea"   on productos for insert with check (es_dueno(negocio_id));
create policy "dueno borra"  on productos for delete using (es_dueno(negocio_id));
drop policy "equipo edita" on grupos_opcion;
create policy "dueno edita" on grupos_opcion for all using (es_dueno(negocio_id)) with check (es_dueno(negocio_id));
drop policy "equipo edita" on opciones;
create policy "equipo actualiza" on opciones for update using (es_miembro(negocio_id));
create policy "dueno crea"   on opciones for insert with check (es_dueno(negocio_id));
create policy "dueno borra"  on opciones for delete using (es_dueno(negocio_id));

-- Equipo del negocio (los correos están en auth.users, por eso va en una función segura)
create or replace function ver_equipo(p_negocio uuid)
returns table (user_id uuid, correo text, rol rol_miembro)
language sql stable security definer set search_path = public as $$
  select m.user_id, u.email::text, m.rol from miembros m join auth.users u on u.id = m.user_id
  where m.negocio_id = p_negocio and es_miembro(p_negocio) order by m.rol, u.email;
$$;

-- El dueño agrega a alguien. Esa persona primero crea su cuenta en /panel/login.
create or replace function agregar_miembro(p_negocio uuid, p_correo text, p_rol rol_miembro)
returns void language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if not es_dueno(p_negocio) then raise exception 'Solo el dueño puede agregar personas'; end if;
  select id into v from auth.users where lower(email) = lower(trim(p_correo));
  if v is null then raise exception 'Ese correo no tiene cuenta. Pídele que entre a /panel/login, cree su cuenta y vuelve a intentarlo'; end if;
  insert into miembros (negocio_id, user_id, rol) values (p_negocio, v, p_rol)
    on conflict (negocio_id, user_id) do update set rol = excluded.rol;
end $$;

create or replace function quitar_miembro(p_negocio uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not es_dueno(p_negocio) then raise exception 'Solo el dueño puede quitar personas'; end if;
  if p_user = auth.uid() then raise exception 'No te puedes quitar a ti mismo'; end if;
  delete from miembros where negocio_id = p_negocio and user_id = p_user;
end $$;

grant execute on function ver_equipo, agregar_miembro, quitar_miembro to authenticated;

-- ---------- En vivo ----------
alter publication supabase_realtime add table llamados;

-- ---------- Permisos de la API ----------
-- Por si el proyecto se creó sin "Grant API access to new tables automatically".
-- No abre nada de más: lo que cada quien puede ver o cambiar lo siguen decidiendo las reglas RLS de arriba.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;
