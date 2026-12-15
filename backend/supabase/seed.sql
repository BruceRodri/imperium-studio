-- Datos ficticios para probar la portada y las reservas contra Supabase local.
-- No incluyen usuarios, teléfonos reales ni información personal.
insert into public.branches (id, name, address, phone, timezone, currency, is_active)
values (
  'a0000000-0000-4000-8000-000000000001',
  'Mercier Barberi · PRUEBA LOCAL',
  'Dirección de muestra · Quito, Ecuador',
  '000-000-0000 (muestra local)',
  'America/Guayaquil',
  'USD',
  true
)
on conflict (id) do nothing;

insert into public.services (id, branch_id, name, price, is_active) values
  ('a0000000-0000-4000-8000-000000000011','a0000000-0000-4000-8000-000000000001','Corte clásico',12,true),
  ('a0000000-0000-4000-8000-000000000012','a0000000-0000-4000-8000-000000000001','Fade + barba',18,true),
  ('a0000000-0000-4000-8000-000000000013','a0000000-0000-4000-8000-000000000001','Corte + diseño',16,true)
on conflict (id) do nothing;

insert into public.promotions (id, branch_id, title, description, price, is_membership, is_active) values
  ('a0000000-0000-4000-8000-000000000021','a0000000-0000-4000-8000-000000000001','Membresía mensual','Cortes ilimitados durante el mes.',30,true,true),
  ('a0000000-0000-4000-8000-000000000022','a0000000-0000-4000-8000-000000000001','Corte + barba','Un look completo a precio especial.',18,false,true)
on conflict (id) do nothing;
