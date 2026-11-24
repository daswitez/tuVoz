-- Borra TODO lo creado por datos_demo.sql (lo marcado "(demo)").
begin;

delete from public.ventas v
where exists (select 1 from public.venta_items vi where vi.venta_id = v.id and vi.nombre_producto like '%(demo)');

delete from public.movimientos_inventario
where producto_id in (select id from public.productos where nombre like '%(demo)');

delete from public.productos where nombre like '%(demo)';
delete from public.categorias where nombre like '%(demo)';

commit;

select
  (select count(*) from public.productos where nombre like '%(demo)') as productos_demo,
  (select count(*) from public.categorias where nombre like '%(demo)') as categorias_demo;
