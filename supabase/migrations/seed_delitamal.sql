-- =====================================================================
--  DeliTamal · carta de prueba (sacada de las cartas del restaurante)
--  1) Cambia TU_CORREO@ejemplo.com por el correo con el que entras al panel
--  2) Los PRECIOS son de ejemplo: cámbialos en el panel (Carta)
--  3) Las carnes de "carne de tu elección" también son de ejemplo
--  4) Las fotos de ejemplo están en public/delitamal/ (se cambian desde el panel)
-- =====================================================================
do $$
declare
  dueno uuid; n uuid; c_des uuid; c_alm uuid; c_esp uuid; c_tam uuid; c_beb uuid; p uuid; g uuid;
begin
  -- el dueño tiene que existir antes (Authentication → Users → Add user)
  select id into dueno from auth.users where lower(email) = lower('TU_CORREO@ejemplo.com');
  if dueno is null then raise exception 'No existe ese usuario: crea primero el usuario en Authentication → Users con ese correo'; end if;

  insert into negocios (slug, nombre, tipo, telefono, minutos_congelar, vende_licor)
    values ('delitamal', 'DeliTamal', 'restaurante', '315 431 1111', 0, false) returning id into n;
  insert into miembros (negocio_id, user_id, rol) values (n, dueno, 'dueno');

  insert into categorias (negocio_id, nombre, icono, orden) values (n, 'Desayunos', '🍳', 0) returning id into c_des;
  insert into categorias (negocio_id, nombre, icono, orden) values (n, 'Almuerzos', '🍛', 1) returning id into c_alm;
  insert into categorias (negocio_id, nombre, icono, orden) values (n, 'Especiales del fin de semana', '🍲', 2) returning id into c_esp;
  insert into categorias (negocio_id, nombre, icono, orden) values (n, 'Tamales', '🫔', 3) returning id into c_tam;
  insert into categorias (negocio_id, nombre, icono, orden) values (n, 'Jugos y bebidas', '🥤', 4) returning id into c_beb;

  -- ---------- Desayuno ----------
  insert into productos (negocio_id, categoria_id, nombre, descripcion, precio, orden, foto_url)
    values (n, c_des, 'Desayuno tradicional', 'Arepa con quesito, huevos pericos y chocolate', 12000, 1, '/delitamal/desayuno.jpg')
    returning id into p;
  insert into grupos_opcion (negocio_id, producto_id, nombre, minimo, maximo, orden) values (n, p, 'Bebida', 1, 1, 1) returning id into g;
  insert into opciones (negocio_id, grupo_id, nombre, orden) values (n, g, 'Chocolate', 1), (n, g, 'Café con leche', 2), (n, g, 'Tinto', 3);

  -- ---------- Menú del día: sopa del día + seco con carne a elección ----------
  insert into productos (negocio_id, categoria_id, nombre, descripcion, precio, orden, foto_url)
    values (n, c_alm, 'Menú del día', 'Sopa del día + arroz, ensalada de remolacha y zanahoria, arepa y tajadas de maduro', 18000, 1, '/delitamal/menu-del-dia.jpg')
    returning id into p;
  -- La cocina deja "disponible" solo la sopa de hoy (si hay una sola, al cliente le sale escogida)
  insert into grupos_opcion (negocio_id, producto_id, nombre, minimo, maximo, orden) values (n, p, 'Sopa del día', 1, 1, 1) returning id into g;
  insert into opciones (negocio_id, grupo_id, nombre, disponible, orden) values
    (n, g, 'Sopa de garbanzo', true, 1), (n, g, 'Sopa de tortilla', false, 2), (n, g, 'Sopa de arveja', false, 3),
    (n, g, 'Sopa de pastas', false, 4), (n, g, 'Sopa de menudencia', false, 5), (n, g, 'Sopa de guineo', false, 6),
    (n, g, 'Sopa de patacón', false, 7), (n, g, 'Sopa de lentejas', false, 8);
  insert into grupos_opcion (negocio_id, producto_id, nombre, minimo, maximo, orden) values (n, p, 'Carne de tu elección', 1, 1, 2) returning id into g;
  insert into opciones (negocio_id, grupo_id, nombre, orden) values (n, g, 'Res', 1), (n, g, 'Cerdo', 2), (n, g, 'Pollo', 3), (n, g, 'Chicharrón', 4);
  insert into grupos_opcion (negocio_id, producto_id, nombre, minimo, maximo, orden) values (n, p, 'Papas', 1, 1, 3) returning id into g;
  insert into opciones (negocio_id, grupo_id, nombre, orden) values (n, g, 'Papas a la francesa', 1), (n, g, 'Papa y yuca sudada', 2);

  -- ---------- Bandeja de frijoles ----------
  insert into productos (negocio_id, categoria_id, nombre, descripcion, precio, orden, foto_url)
    values (n, c_alm, 'Bandeja de frijoles', 'Arroz, ensalada de remolacha y zanahoria, tajada de maduro y papas a la francesa', 20000, 2, '/delitamal/bandeja-frijoles.jpg')
    returning id into p;
  insert into grupos_opcion (negocio_id, producto_id, nombre, minimo, maximo, orden) values (n, p, 'Carne de tu elección', 1, 1, 1) returning id into g;
  insert into opciones (negocio_id, grupo_id, nombre, orden) values (n, g, 'Res', 1), (n, g, 'Cerdo', 2), (n, g, 'Pollo', 3), (n, g, 'Chicharrón', 4);

  -- ---------- Especiales (solo salen ese día) ----------
  insert into productos (negocio_id, categoria_id, nombre, descripcion, precio, orden, dias, foto_url) values
    (n, c_esp, 'Mondongo', 'Con arroz, aguacate, banano y arepa', 22000, 1, '{6}', null),
    (n, c_esp, 'Sancocho', 'Con arroz, ensalada, aguacate, plátano y arepa', 22000, 2, '{0}', '/delitamal/sancocho.jpg'),
    (n, c_esp, 'Bandeja paisa', 'Frijoles, arroz, chicharrón, carne molida, huevo, maduro y arepa', 26000, 3, '{0,6}', null),
    (n, c_esp, 'Sobrebarriga', 'Con arroz, papas y ensalada', 24000, 4, '{0,6}', null);

  -- ---------- Tamales ----------
  insert into productos (negocio_id, categoria_id, nombre, precio, orden) values (n, c_tam, 'Tamal', 12000, 1) returning id into p;
  insert into grupos_opcion (negocio_id, producto_id, nombre, minimo, maximo, orden) values (n, p, 'Tipo de tamal', 1, 1, 1) returning id into g;
  insert into opciones (negocio_id, grupo_id, nombre, orden) values (n, g, 'Costilla', 1), (n, g, 'Cerdo', 2), (n, g, 'Chicharrón', 3);
  insert into grupos_opcion (negocio_id, producto_id, nombre, minimo, maximo, orden) values (n, p, 'Acompáñalo con', 0, 2, 2) returning id into g;
  insert into opciones (negocio_id, grupo_id, nombre, extra, orden) values (n, g, 'Arepa', 1500, 1), (n, g, 'Chocolate', 3000, 2);

  -- ---------- Bebidas ----------
  insert into productos (negocio_id, categoria_id, nombre, precio, orden) values (n, c_beb, 'Jugo natural', 5000, 1) returning id into p;
  insert into grupos_opcion (negocio_id, producto_id, nombre, minimo, maximo, orden) values (n, p, 'Sabor', 1, 1, 1) returning id into g;
  insert into opciones (negocio_id, grupo_id, nombre, orden) values (n, g, 'Maracuyá', 1);
  insert into grupos_opcion (negocio_id, producto_id, nombre, minimo, maximo, orden) values (n, p, 'Preparado en', 1, 1, 2) returning id into g;
  insert into opciones (negocio_id, grupo_id, nombre, orden) values (n, g, 'Agua', 1), (n, g, 'Leche', 2);
  insert into productos (negocio_id, categoria_id, nombre, precio, orden) values
    (n, c_beb, 'Guarapo', 3000, 2), (n, c_beb, 'Claro', 3500, 3), (n, c_beb, 'Mazamorra', 4000, 4);

  -- ---------- 10 mesas (cada una con su código para el QR) ----------
  insert into mesas (negocio_id, nombre, orden) select n, 'Mesa ' || i, i from generate_series(1, 10) i;
end $$;
