-- =====================================================================
--  0002 · Modo restaurante (carta virtual por mesa)
--  El cliente escanea el QR de su mesa, pide desde el celular, el pedido
--  llega a la pantalla de la cocina y el mesero lo lleva a la mesa.
--  Correr DESPUÉS de 0001_inicial.sql
-- =====================================================================

-- Tipo de negocio: cambia las pantallas del panel
alter table negocios add column tipo text not null default 'granizados'
  check (tipo in ('granizados', 'restaurante'));

-- ---------- Mesas (cada una tiene su QR) ----------
create table mesas (
  id         uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references negocios on delete cascade,
  nombre     text not null,                                   -- "Mesa 5", "Barra"
  -- va en el QR. Difícil de adivinar: así no piden desde la casa inventándose una mesa
  codigo     text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
  activa     boolean not null default true,
  orden      int not null default 0
);
create index on mesas (negocio_id);

-- ---------- Productos que salen solo ciertos días ----------
-- 0 = domingo … 6 = sábado. null = todos los días. Ej: mondongo {6}, sancocho {0}
alter table productos add column dias smallint[];

-- ---------- Opciones por producto ----------
-- "Escoge tu carne" (1), "Papas" (1), "Tipo de tamal" (1), "Adiciones" (0 a 3)…
create table grupos_opcion (
  id          uuid primary key default gen_random_uuid(),
  negocio_id  uuid not null references negocios on delete cascade,
  producto_id uuid not null references productos on delete cascade,
  nombre      text not null,
  minimo      int not null default 1 check (minimo >= 0),    -- 0 = opcional
  maximo      int not null default 1 check (maximo >= 1),
  orden       int not null default 0,
  check (maximo >= minimo)
);
create index on grupos_opcion (producto_id);

create table opciones (
  id         uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references negocios on delete cascade,
  grupo_id   uuid not null references grupos_opcion on delete cascade,
  nombre     text not null,
  extra      int not null default 0 check (extra >= 0),     -- se suma al precio
  disponible boolean not null default true,                  -- la cocina la apaga cuando se acaba
  orden      int not null default 0
);
create index on opciones (grupo_id);

-- ---------- Pedidos con mesa y opciones ----------
alter table pedidos add column mesa_id uuid references mesas on delete set null;
alter table pedido_items add column opciones text[] not null default '{}';

-- ---------- Seguridad ----------
alter table mesas         enable row level security;
alter table grupos_opcion enable row level security;
alter table opciones      enable row level security;

-- Las mesas NO son públicas (el código del QR es la "llave"); el cliente entra por ver_mesa()
create policy "equipo edita" on mesas         for all using (es_miembro(negocio_id)) with check (es_miembro(negocio_id));
create policy "menu publico" on grupos_opcion for select using (true);
create policy "equipo edita" on grupos_opcion for all using (es_miembro(negocio_id)) with check (es_miembro(negocio_id));
create policy "menu publico" on opciones      for select using (true);
create policy "equipo edita" on opciones      for all using (es_miembro(negocio_id)) with check (es_miembro(negocio_id));

-- =====================================================================
--  Funciones para el cliente en la mesa
-- =====================================================================

-- ¿Este QR es de una mesa activa de este negocio?
create or replace function ver_mesa(p_slug text, p_codigo text)
returns table (id uuid, nombre text)
language sql stable security definer set search_path = public as $$
  select m.id, m.nombre from mesas m join negocios n on n.id = m.negocio_id
  where n.slug = p_slug and m.codigo = p_codigo and m.activa;
$$;

-- Pedido desde la mesa: precios y opciones se revisan aquí (el cliente no puede inventarse nada)
-- items: [{ "producto_id": "...", "cantidad": 1, "opciones": ["uuid", ...], "sabores": [], "nota": "" }]
create or replace function crear_pedido_mesa(
  p_slug text, p_codigo text, p_items jsonb, p_nombre text default null, p_nota text default null
) returns table (id uuid, numero int, total int)
language plpgsql security definer set search_path = public as $$
declare
  n negocios; m mesas; it jsonb; prod productos; g grupos_opcion;
  v_ids uuid[]; v_validas int; v_extra int; v_cant int; v_nombres text[]; v_sabores text[];
  v_lineas jsonb := '[]'; v_total int := 0; v_pedido uuid; v_numero int; v_hoy int;
begin
  select * into n from negocios where slug = p_slug;
  if n.id is null then raise exception 'Negocio no encontrado'; end if;
  if not n.abierto then raise exception 'En este momento no estamos recibiendo pedidos'; end if;
  select * into m from mesas where codigo = p_codigo and negocio_id = n.id and activa;
  if m.id is null then raise exception 'Este QR no es válido. Pídele ayuda al mesero'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'El pedido está vacío'; end if;
  if jsonb_array_length(p_items) > 30 then raise exception 'Demasiados productos'; end if;
  v_hoy := extract(dow from now() at time zone 'America/Bogota')::int;

  for it in select * from jsonb_array_elements(p_items) loop
    select * into prod from productos where productos.id = (it->>'producto_id')::uuid and negocio_id = n.id and activo;
    if prod.id is null then raise exception 'Un producto ya no existe'; end if;
    if not prod.disponible then raise exception '% ya no está disponible', prod.nombre; end if;
    if prod.dias is not null and not (v_hoy = any(prod.dias)) then raise exception '% no sale hoy', prod.nombre; end if;
    v_cant := greatest(1, least(50, coalesce((it->>'cantidad')::int, 1)));

    -- opciones escogidas: deben ser de este producto y estar disponibles
    select coalesce(array_agg(distinct x::uuid), '{}') into v_ids
      from jsonb_array_elements_text(coalesce(it->'opciones', '[]')) x;
    select count(*), coalesce(sum(o.extra), 0) into v_validas, v_extra
      from opciones o join grupos_opcion gr on gr.id = o.grupo_id
      where o.id = any(v_ids) and gr.producto_id = prod.id and o.disponible;
    if v_validas <> cardinality(v_ids) then raise exception 'Una de las opciones de % ya no está disponible', prod.nombre; end if;
    for g in select * from grupos_opcion where producto_id = prod.id loop
      select count(*) into v_validas from opciones o where o.grupo_id = g.id and o.id = any(v_ids);
      if v_validas < g.minimo then raise exception '%: falta escoger "%"', prod.nombre, g.nombre; end if;
      if v_validas > g.maximo then raise exception '%: máximo % en "%"', prod.nombre, g.maximo, g.nombre; end if;
    end loop;
    select coalesce(array_agg(o.nombre order by gr.orden, o.orden), '{}') into v_nombres
      from opciones o join grupos_opcion gr on gr.id = o.grupo_id where o.id = any(v_ids);

    -- granizados (por si una granizadería también usa mesas)
    v_sabores := '{}';
    if prod.es_granizado then
      select coalesce(array_agg(s.nombre order by s.nombre), '{}') into v_sabores from sabores s
        where s.negocio_id = n.id and s.id::text in (select jsonb_array_elements_text(coalesce(it->'sabores', '[]')))
          and s.activo and s.estado in ('listo', 'pocos');
      if cardinality(v_sabores) = 0 or cardinality(v_sabores) <> jsonb_array_length(coalesce(it->'sabores', '[]'))
        then raise exception 'Uno de los sabores de % ya no está disponible', prod.nombre; end if;
      if cardinality(v_sabores) > prod.max_sabores then raise exception '% lleva máximo % sabores', prod.nombre, prod.max_sabores; end if;
    end if;

    v_total := v_total + (prod.precio + v_extra) * v_cant;
    v_lineas := v_lineas || jsonb_build_object('producto_id', prod.id, 'nombre', prod.nombre, 'precio', prod.precio + v_extra,
      'cantidad', v_cant, 'opciones', to_jsonb(v_nombres), 'sabores', to_jsonb(v_sabores), 'nota', left(it->>'nota', 120));
  end loop;

  perform pg_advisory_xact_lock(hashtext(n.id::text));
  select coalesce(max(p.numero), 0) + 1 into v_numero from pedidos p
    where p.negocio_id = n.id and p.creado >= date_trunc('day', now() at time zone 'America/Bogota') at time zone 'America/Bogota';

  insert into pedidos (negocio_id, numero, nombre, mesa, mesa_id, nota, total)
    values (n.id, v_numero, left(coalesce(nullif(trim(p_nombre), ''), m.nombre), 60), m.nombre, m.id, left(p_nota, 200), v_total)
    returning pedidos.id into v_pedido;

  insert into pedido_items (pedido_id, producto_id, nombre, precio, cantidad, opciones, sabores, nota)
    select v_pedido, (l->>'producto_id')::uuid, l->>'nombre', (l->>'precio')::int, (l->>'cantidad')::int,
      array(select jsonb_array_elements_text(l->'opciones')), array(select jsonb_array_elements_text(l->'sabores')), l->>'nota'
    from jsonb_array_elements(v_lineas) l;

  return query select v_pedido, v_numero, v_total;
end $$;
grant execute on function ver_mesa          to anon, authenticated;
grant execute on function crear_pedido_mesa to anon, authenticated;

-- ver_pedido ahora devuelve la mesa y las opciones de cada producto
drop function ver_pedido(uuid);
create function ver_pedido(p_id uuid)
returns table (numero int, estado estado_pedido, total int, nombre text, negocio text, creado timestamptz, mesa text, items jsonb)
language sql stable security definer set search_path = public as $$
  select p.numero, p.estado, p.total, p.nombre, n.nombre, p.creado, p.mesa,
    coalesce((select jsonb_agg(jsonb_build_object('nombre', i.nombre, 'cantidad', i.cantidad, 'sabores', i.sabores, 'opciones', i.opciones, 'nota', i.nota) order by i.id)
      from pedido_items i where i.pedido_id = p.id), '[]')
  from pedidos p join negocios n on n.id = p.negocio_id where p.id = p_id;
$$;
grant execute on function ver_pedido to anon, authenticated;

-- crear_negocio ahora recibe el tipo
drop function crear_negocio(text, text);
create function crear_negocio(p_nombre text, p_slug text, p_tipo text default 'granizados') returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if auth.uid() is null then raise exception 'Inicia sesión'; end if;
  insert into negocios (nombre, slug, tipo) values (trim(p_nombre), lower(p_slug), p_tipo) returning id into v;
  insert into miembros values (v, auth.uid(), 'dueno');
  return v;
end $$;
grant execute on function crear_negocio to authenticated;

-- En vivo: cuando la cocina apaga una opción ("se acabó el cerdo"), el cliente lo ve
alter publication supabase_realtime add table opciones;
