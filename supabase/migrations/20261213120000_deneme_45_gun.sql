-- Deneme süresi 14 → 45 gün.
-- Varsayılan aboneliği kuran trigger fonksiyonu güncellenir; ayrıca şu an
-- denemede olan kurumların bitişi started_at + 45 güne çekilir (henüz dolmamış
-- 14 günlük denemeler de uzasın, yeni dönem = yeni uyarı için uyarı işareti
-- sıfırlanır). Dolmuş/askıya alınmış kurumlara dokunulmaz.

create or replace function private.create_default_subscription()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.tenant_subscriptions (tenant_id, plan, trial_ends_at)
  values (new.id, 'tek_uzman', now() + interval '45 days')
  on conflict (tenant_id) do nothing;
  return new;
end;
$$;

update public.tenant_subscriptions s
   set trial_ends_at = s.started_at + interval '45 days',
       expiry_warned_at = null
  from public.tenants t
 where t.id = s.tenant_id
   and t.status = 'trial';
