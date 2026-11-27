-- =====================================================================
-- Código QR por producto: el comerciante pega su propia etiqueta QR
-- (ya impresa) y luego la escanea para encontrar el producto.
-- Ejecutar en Supabase: SQL Editor → pegar todo → Run
-- =====================================================================

alter table public.productos add column if not exists codigo_qr text;

-- Un mismo QR no puede apuntar a dos productos activos del mismo negocio.
create unique index if not exists productos_codigo_qr_unico
  on public.productos (negocio_id, codigo_qr)
  where codigo_qr is not null and activo;
