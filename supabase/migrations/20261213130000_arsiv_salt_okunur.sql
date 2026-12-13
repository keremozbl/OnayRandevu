-- Arşiv (suspended/cancelled) kurum artık panele SOKULUR ama SALT-OKUNUR olur.
-- Eskiden suspended/cancelled kurum /askida'ya yönlendiriliyordu (tam engel);
-- yeni davranış: deneme bitince kullanıcı girer ve geçmiş verisini görebilir,
-- fakat hiçbir yazma/yönetim işlemi yapamaz.
--
-- Kilit TEK noktada: private.allows(). Okuma izinleri (`*.read`) her zaman açık;
-- diğer bütün izinler (write/manage/erase) kurum arşivdeyse reddedilir. Böylece
-- 57 yazma politikasının tamamı kendiliğinden salt-okunur olur (Kural 3: kilit
-- veritabanında). Fonksiyon bilerek `security definer` DEĞİL — çağıran sorguya
-- inline edilir; eklenen tenants okuması kullanıcının kendi kurumuna ait satırı
-- okur (tenants SELECT politikası zaten izin verir).

create or replace function private.allows(
  _perm     text,
  _tenant   uuid,
  _branch   uuid default null,
  _resource uuid default null
)
returns boolean
language sql
stable
set search_path = ''
as $$
  select (
         _tenant   = any (select unnest(private.tenants_with(_perm)))
      or _branch   = any (select unnest(private.branches_with(_perm)))
      or _resource = any (select unnest(private.resources_with(_perm)))
     )
     and (
       _perm like '%.read'
       or not exists (
         select 1 from public.tenants t
         where t.id = _tenant and t.status in ('suspended', 'cancelled')
       )
     );
$$;
