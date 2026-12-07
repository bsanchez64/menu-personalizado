-- =====================================================================
--  Granizados · esquema inicial (varios negocios en la misma base)
--  Cada tabla lleva negocio_id. Los dueños ven solo lo de sus negocios
--  (RLS). Los clientes (sin cuenta) solo leen el menú y piden por
--  funciones seguras (crear_pedido / ver_pedido).
-- =====================================================================


-- ---------- Negocios y quién los maneja ----------
create table negocios (
  id              uuid primary key default gen_random_uuid(),
  slug            text unique not null check (slug ~ '^[a-z0-9-]{3,40}$'), -- va en el link: /enclocha2
  nombre          text not null,
  logo_url        text,
  telefono        text,
  direccion       text,
  abierto         boolean not null default true,      -- el dueño lo apaga para no recibir pedidos
  minutos_congelar int not null default 150,          -- cuánto tarda la máquina en tener listo un sabor
  vende_licor     boolean not null default true,
  creado          timestamptz not null default now()
);

create type rol_miembro as enum ('dueno', 'empleado');
create table miembros (
  negocio_id uuid references negocios on delete cascade,
  user_id    uuid references auth.users on delete cascade,
  rol        rol_miembro not null default 'empleado',
  primary key (negocio_id, user_id)
);

-- ¿el usuario actual trabaja en ese negocio?
create or replace function es_miembro(n uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from miembros where negocio_id = n and user_id = auth.uid());
$$;

-- ---------- Sabores con estado en vivo ----------
-- apagado: máquina sin prender · congelando: prendida, listo_aprox dice cuándo
-- listo · pocos: se está acabando · agotado
create type estado_sabor as enum ('apagado', 'congelando', 'listo', 'pocos', 'agotado');
create table sabores (
  id          uuid primary key default gen_random_uuid(),
  negocio_id  uuid not null references negocios on delete cascade,
  nombre      text not null,
  color       text not null default '#ff3fd1',
  activo      boolean not null default true,          -- se muestra en el menú
  estado      estado_sabor not null default 'apagado',
  listo_aprox timestamptz,
  orden       int not null default 0,
  actualizado timestamptz not null default now()
);
create index on sabores (negocio_id);

-- ---------- Menú ----------
create table categorias (
  id         uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references negocios on delete cascade,
  nombre     text not null,
  icono      text not null default '🍧',
  orden      int not null default 0
);
create table productos (
  id           uuid primary key default gen_random_uuid(),
  negocio_id   uuid not null references negocios on delete cascade,
  categoria_id uuid references categorias on delete set null,
  nombre       text not null,
  descripcion  text,
  foto_url     text,
  precio       int not null check (precio >= 0),
  es_granizado boolean not null default false,       -- pide escoger sabores
  max_sabores  int not null default 2,
  es_licor     boolean not null default false,       -- pide confirmar mayoría de edad
  disponible   boolean not null default true,
  activo       boolean not null default true,
  orden        int not null default 0
);
create index on productos (negocio_id);

-- ---------- Clientes (para la tarjeta de sellos y los recordatorios) ----------
create table clientes (
  id              uuid primary key default gen_random_uuid(),
  negocio_id      uuid not null references negocios on delete cascade,
  telefono        text not null,
  nombre          text,
  acepta_promos   boolean not null default false,   -- autorización expresa (Ley 1581)
  acepta_promos_en timestamptz,
  ultima_visita   timestamptz,
  visitas         int not null default 0,
  unique (negocio_id, telefono)
);

-- ---------- Pedidos ----------
create type estado_pedido as enum ('nuevo', 'preparando', 'listo', 'entregado', 'cancelado');
create table pedidos (
  id          uuid primary key default gen_random_uuid(),   -- el cliente lo usa para seguir su pedido
  negocio_id  uuid not null references negocios on delete cascade,
  numero      int not null,
  cliente_id  uuid references clientes on delete set null,
  nombre      text not null,
  telefono    text,
  mesa        text,
  nota        text,
  estado      estado_pedido not null default 'nuevo',
  total       int not null,
  pago        text not null default 'efectivo' check (pago in ('efectivo', 'transferencia')),
  pagado      boolean not null default false,
  creado      timestamptz not null default now(),
  actualizado timestamptz not null default now()
);
create index on pedidos (negocio_id, creado desc);

create table pedido_items (
  id          bigserial primary key,
  pedido_id   uuid not null references pedidos on delete cascade,
  producto_id uuid references productos on delete set null,
  nombre      text not null,           -- foto del momento: si cambia el menú, el pedido no cambia
  precio      int not null,
  cantidad    int not null check (cantidad between 1 and 50),
  sabores     text[] not null default '{}',
  nota        text
);

-- Tokens para mandar notificaciones push a la app del dueño
create table push_tokens (
  token      text primary key,
  user_id    uuid not null references auth.users on delete cascade,
  negocio_id uuid not null references negocios on delete cascade,
  creado     timestamptz not null default now()
);

-- =====================================================================
--  Seguridad (RLS)
-- =====================================================================
alter table negocios     enable row level security;
alter table miembros     enable row level security;
alter table sabores      enable row level security;
alter table categorias   enable row level security;
alter table productos    enable row level security;
alter table clientes     enable row level security;
alter table pedidos      enable row level security;
alter table pedido_items enable row level security;
alter table push_tokens  enable row level security;

-- Menú público: cualquiera lo lee (así el link del cliente funciona sin cuenta)
create policy "menu publico" on negocios   for select using (true);
create policy "menu publico" on sabores    for select using (activo or es_miembro(negocio_id));
create policy "menu publico" on categorias for select using (true);
create policy "menu publico" on productos  for select using (activo or es_miembro(negocio_id));

-- El equipo del negocio maneja todo lo suyo
create policy "equipo edita" on negocios   for update using (es_miembro(id));
create policy "equipo edita" on sabores    for all using (es_miembro(negocio_id)) with check (es_miembro(negocio_id));
create policy "equipo edita" on categorias for all using (es_miembro(negocio_id)) with check (es_miembro(negocio_id));
create policy "equipo edita" on productos  for all using (es_miembro(negocio_id)) with check (es_miembro(negocio_id));
create policy "equipo ve"    on clientes   for select using (es_miembro(negocio_id));
create policy "equipo ve"    on pedidos    for select using (es_miembro(negocio_id));
create policy "equipo edita" on pedidos    for update using (es_miembro(negocio_id));
create policy "equipo ve"    on pedido_items for select using (exists (select 1 from pedidos p where p.id = pedido_id and es_miembro(p.negocio_id)));
create policy "mis negocios" on miembros   for select using (user_id = auth.uid());
create policy "mis tokens"   on push_tokens for all using (user_id = auth.uid()) with check (user_id = auth.uid() and es_miembro(negocio_id));

-- =====================================================================
--  Funciones para el cliente (sin cuenta)
-- =====================================================================

-- Crea el pedido calculando los precios aquí (el cliente no puede inventarse precios)
-- items: [{ "producto_id": "...", "cantidad": 1, "sabores": ["uuid", ...], "nota": "" }]
create or replace function crear_pedido(
  p_slug text, p_nombre text, p_telefono text, p_items jsonb,
  p_pago text default 'efectivo', p_mesa text default null, p_nota text default null,
  p_mayor_edad boolean default false, p_acepta_promos boolean default false
) returns table (id uuid, numero int, total int)
language plpgsql security definer set search_path = public as $$
declare
  n negocios; it jsonb; prod productos; v_sabores text[]; v_total int := 0;
  v_pedido uuid; v_numero int; v_cliente uuid; v_tel text; v_licor boolean := false;
begin
  select * into n from negocios where slug = p_slug;
  if n.id is null then raise exception 'Negocio no encontrado'; end if;
  if not n.abierto then raise exception 'El negocio no está recibiendo pedidos ahora'; end if;
  if coalesce(trim(p_nombre), '') = '' then raise exception 'Escribe tu nombre'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'El pedido está vacío'; end if;
  if jsonb_array_length(p_items) > 30 then raise exception 'Demasiados productos'; end if;
  if p_pago not in ('efectivo', 'transferencia') then raise exception 'Forma de pago inválida'; end if;
  v_tel := nullif(regexp_replace(coalesce(p_telefono, ''), '\D', '', 'g'), '');

  -- revisar cada producto y calcular el total
  for it in select * from jsonb_array_elements(p_items) loop
    select * into prod from productos where productos.id = (it->>'producto_id')::uuid and negocio_id = n.id and activo;
    if prod.id is null then raise exception 'Un producto ya no existe'; end if;
    if not prod.disponible then raise exception '% no está disponible', prod.nombre; end if;
    if prod.es_licor then v_licor := true; end if;
    if prod.es_granizado then
      select coalesce(array_agg(s.nombre order by s.nombre), '{}') into v_sabores from sabores s
        where s.negocio_id = n.id and s.id::text in (select jsonb_array_elements_text(coalesce(it->'sabores', '[]')))
          and s.activo and s.estado in ('listo', 'pocos');
      if cardinality(v_sabores) = 0 then raise exception 'Escoge un sabor que esté listo para %', prod.nombre; end if;
      if cardinality(v_sabores) <> jsonb_array_length(coalesce(it->'sabores', '[]')) then raise exception 'Uno de los sabores ya no está disponible'; end if;
      if cardinality(v_sabores) > prod.max_sabores then raise exception '% lleva máximo % sabores', prod.nombre, prod.max_sabores; end if;
    end if;
    v_total := v_total + prod.precio * greatest(1, least(50, coalesce((it->>'cantidad')::int, 1)));
  end loop;
  if v_licor and not p_mayor_edad then raise exception 'Para pedir licor debes confirmar que eres mayor de edad'; end if;

  -- cliente (para sellos y recordatorios; las promos solo con autorización)
  if v_tel is not null then
    insert into clientes (negocio_id, telefono, nombre, acepta_promos, acepta_promos_en)
      values (n.id, v_tel, trim(p_nombre), p_acepta_promos, case when p_acepta_promos then now() end)
    on conflict (negocio_id, telefono) do update set nombre = excluded.nombre,
      acepta_promos = clientes.acepta_promos or excluded.acepta_promos,
      acepta_promos_en = coalesce(clientes.acepta_promos_en, excluded.acepta_promos_en)
    returning clientes.id into v_cliente;
  end if;

  -- número consecutivo por negocio y por día (se reinicia cada día)
  perform pg_advisory_xact_lock(hashtext(n.id::text));
  select coalesce(max(p.numero), 0) + 1 into v_numero from pedidos p
    where p.negocio_id = n.id and p.creado >= date_trunc('day', now() at time zone 'America/Bogota') at time zone 'America/Bogota';

  insert into pedidos (negocio_id, numero, cliente_id, nombre, telefono, mesa, nota, total, pago)
    values (n.id, v_numero, v_cliente, left(trim(p_nombre), 60), v_tel, left(p_mesa, 20), left(p_nota, 200), v_total, p_pago)
    returning pedidos.id into v_pedido;

  for it in select * from jsonb_array_elements(p_items) loop
    select * into prod from productos where productos.id = (it->>'producto_id')::uuid;
    select coalesce(array_agg(s.nombre order by s.nombre), '{}') into v_sabores from sabores s
      where prod.es_granizado and s.id::text in (select jsonb_array_elements_text(coalesce(it->'sabores', '[]')));
    insert into pedido_items (pedido_id, producto_id, nombre, precio, cantidad, sabores, nota)
      values (v_pedido, prod.id, prod.nombre, prod.precio, greatest(1, least(50, coalesce((it->>'cantidad')::int, 1))), v_sabores, left(it->>'nota', 120));
  end loop;

  return query select v_pedido, v_numero, v_total;
end $$;

-- El cliente sigue su pedido con el id (es imposible de adivinar)
create or replace function ver_pedido(p_id uuid)
returns table (numero int, estado estado_pedido, total int, nombre text, negocio text, creado timestamptz, items jsonb)
language sql stable security definer set search_path = public as $$
  select p.numero, p.estado, p.total, p.nombre, n.nombre, p.creado,
    coalesce((select jsonb_agg(jsonb_build_object('nombre', i.nombre, 'cantidad', i.cantidad, 'sabores', i.sabores)) from pedido_items i where i.pedido_id = p.id), '[]')
  from pedidos p join negocios n on n.id = p.negocio_id where p.id = p_id;
$$;

grant execute on function crear_pedido to anon, authenticated;
grant execute on function ver_pedido   to anon, authenticated;

-- Cuando un pedido se entrega: sumar visita del cliente (sellos / recordatorios)
create or replace function al_entregar() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.actualizado := now();
  if new.estado = 'entregado' and old.estado <> 'entregado' and new.cliente_id is not null then
    update clientes set visitas = visitas + 1, ultima_visita = now() where id = new.cliente_id;
  end if;
  return new;
end $$;
create trigger pedidos_actualizado before update on pedidos for each row execute function al_entregar();

-- Sabores: guardar cuándo cambió
create or replace function tocar_actualizado() returns trigger language plpgsql as $$
begin new.actualizado := now(); return new; end $$;
create trigger sabores_actualizado before update on sabores for each row execute function tocar_actualizado();

-- Crear un negocio y quedar como dueño (lo llama la app al registrarse)
create or replace function crear_negocio(p_nombre text, p_slug text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if auth.uid() is null then raise exception 'Inicia sesión'; end if;
  insert into negocios (nombre, slug) values (trim(p_nombre), lower(p_slug)) returning id into v;
  insert into miembros values (v, auth.uid(), 'dueno');
  return v;
end $$;
grant execute on function crear_negocio to authenticated;

-- =====================================================================
--  Tiempo real: la web del cliente escucha los sabores; la app, los pedidos
-- =====================================================================
alter publication supabase_realtime add table sabores, productos, pedidos, negocios;
