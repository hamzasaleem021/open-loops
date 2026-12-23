-- Apply together with the dual-transport push function, before enabling FCM.
-- Retain current RLS, scheduling, per-device preferences and delivery records.
begin;
alter table public.push_subscriptions drop constraint if exists push_endpoint_https;
alter table public.push_subscriptions drop constraint if exists push_endpoint_transport;
alter table public.push_subscriptions add constraint push_endpoint_transport check (
  endpoint like 'https://%' or (
    left(endpoint,4)='fcm:' and length(endpoint) between 24 and 4096
    and substring(endpoint from 5) !~ '[^[:alnum:]_:-]'
    and p256dh='fcm' and auth='fcm'
  )
);
-- Keep the existing scheduler configuration restricted to the server role.
create or replace function public.push_config()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_object_agg(name, decrypted_secret), '{}'::jsonb)
  from vault.decrypted_secrets
  where name in ('open_loops_cron_secret', 'open_loops_vapid_public',
                 'open_loops_vapid_private', 'open_loops_action_secret', 'open_loops_fcm');
$$;
revoke all on function public.push_config() from public, anon, authenticated;
grant execute on function public.push_config() to service_role;
commit;
