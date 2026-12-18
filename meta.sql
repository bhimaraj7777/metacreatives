create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
create table public.meta_sessions (
 nonce uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users on delete cascade,
 browser uuid, expires timestamptz not null default now()+interval '10 minutes'
);
create index meta_sessions_user on public.meta_sessions(user_id);
create table public.meta_accounts (
 workspace_id uuid not null references public.workspaces on delete cascade,
 account text not null check(account ~ '^act_[0-9]+$'),
 user_id uuid not null references auth.users on delete cascade,
 name text not null,currency text not null,zone text not null,
 hours int not null default 24 check(hours in (0,1,6,24)),
 next_run timestamptz default now(), last_sync timestamptz,
 lease uuid,locked_until timestamptz,problem text,
 primary key(workspace_id,account)
);
create index meta_accounts_user on public.meta_accounts(user_id);
create index meta_due on public.meta_accounts(next_run) where hours>0;
create table public.meta_days(
 workspace_id uuid not null,account text not null,day date not null,ad text not null,metrics jsonb not null,
 primary key(workspace_id,account,day,ad),
 foreign key(workspace_id,account) references public.meta_accounts on delete cascade
);
alter table public.meta_connections add column expires timestamptz;
alter table public.meta_connections add column revision uuid not null default gen_random_uuid();
alter table public.meta_sessions enable row level security;
alter table public.meta_accounts enable row level security;
alter table public.meta_days enable row level security;
revoke all on public.meta_sessions,public.meta_accounts,public.meta_days from anon,authenticated,public;
grant all on public.meta_sessions,public.meta_accounts,public.meta_days to service_role;
create policy no_browser on public.meta_sessions to authenticated using(false) with check(false);
grant select on public.meta_accounts,public.meta_days to authenticated;
create policy member_read on public.meta_accounts for select to authenticated using(workspace_id in(select id from public.workspaces));
create policy member_read on public.meta_days for select to authenticated using(workspace_id in(select id from public.workspaces));
create function public.meta_report(w uuid,a text) returns jsonb language sql stable security invoker set search_path='' as $$
select coalesce(jsonb_agg(metrics order by day,ad),'[]'::jsonb) from public.meta_days where workspace_id=w and account=a
$$;
revoke all on function public.meta_report(uuid,text) from public,anon;
grant execute on function public.meta_report(uuid,text) to authenticated;
select vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'mcs_meta_cipher');
create function mcs_private.meta_key() returns text language sql security definer set search_path='' as $$
select decrypted_secret from vault.decrypted_secrets where name='mcs_meta_cipher'
$$;
revoke all on function mcs_private.meta_key() from public,anon,authenticated;
grant execute on function mcs_private.meta_key() to service_role;
create function public.mcs_key() returns text language sql security invoker set search_path='' as $$ select mcs_private.meta_key() $$;
revoke all on function public.mcs_key() from public,anon,authenticated;
grant execute on function public.mcs_key() to service_role;
create table mcs_private.ticks(ticket uuid primary key,until_time timestamptz not null);
alter table mcs_private.ticks enable row level security;
revoke all on mcs_private.ticks from public,anon,authenticated;
grant usage on schema mcs_private to service_role;
grant all on mcs_private.ticks to service_role;
create function public.consume_tick(t uuid) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 delete from mcs_private.ticks where ticket=t and until_time>now();
 return found;
end $$;
create function public.claim_meta(w uuid,a text,u uuid,manual boolean) returns uuid language plpgsql security invoker set search_path='' as $$
declare job uuid;
begin
 update public.meta_accounts set lease=gen_random_uuid(), locked_until=now()+interval '4 minutes'
 where workspace_id=w and account=a and user_id=u and (locked_until is null or locked_until<now())
 and (manual or (hours>0 and next_run<=now()))
 and exists(select 1 from public.workspaces where id=w and owner_id=u)
 returning lease into job;
 return job;
end $$;
create function public.finish_meta(w uuid,a text,u uuid,job uuid,rev uuid,start_day date,end_day date,items jsonb,err text) returns boolean language plpgsql security invoker set search_path='' as $$
declare h int;
begin
 select hours into h from public.meta_accounts where workspace_id=w and account=a and lease=job and user_id=u for update;
 if not found then return false; end if;
 if err is null then
 if not exists(select 1 from public.meta_connections where user_id=u and revision=rev) then return false; end if;
 delete from public.meta_days where workspace_id=w and account=a and (day between start_day and end_day or day<end_day-89);
 insert into public.meta_days select w,a,(x->>'day')::date,x->>'id',x from jsonb_array_elements(items) x;
 end if;
 update public.meta_accounts set last_sync=case when err is null then now() else last_sync end,problem=err,lease=null,locked_until=null,
 next_run=case when h=0 or err='Reconnect Meta' then null when err is not null then now()+interval '30 minutes' else now()+make_interval(hours=>h) end
 where workspace_id=w and account=a;
 return true;
end $$;
revoke all on function public.consume_tick(uuid),public.claim_meta(uuid,text,uuid,boolean),public.finish_meta(uuid,text,uuid,uuid,uuid,date,date,jsonb,text) from public,anon,authenticated;
grant execute on function public.consume_tick(uuid),public.claim_meta(uuid,text,uuid,boolean),public.finish_meta(uuid,text,uuid,uuid,uuid,date,date,jsonb,text) to service_role;
create function mcs_private.tick() returns void language plpgsql security invoker set search_path='' as $$
declare ticket uuid:=gen_random_uuid();
begin
 delete from public.meta_sessions where expires<now();
 delete from mcs_private.ticks where until_time<now();
 if exists(select from public.meta_accounts where hours>0 and next_run<=now() and (locked_until is null or locked_until<now())) then
 insert into mcs_private.ticks values(ticket,now()+interval '2 minutes');
 perform net.http_post(url:='https://hskonedcdmvmjwiyqjrt.supabase.co/functions/v1/meta-ads',headers:='{"Content-Type":"application/json"}'::jsonb,body:=jsonb_build_object('action','tick','ticket',ticket),timeout_milliseconds:=100000);
 end if;
end $$;
revoke all on function mcs_private.tick() from public,anon,authenticated;
select cron.schedule('creative-score-meta','*/5 * * * *','select mcs_private.tick()');
grant select(id,owner_id) on public.workspaces to service_role;
alter table public.meta_sessions add column pending_cipher text, add column token_expiry timestamptz;
