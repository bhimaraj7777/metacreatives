create table public.plan_catalog(
 code text primary key, seats int not null, accounts int not null, schedules int not null, import_rows int not null, email boolean not null);
insert into public.plan_catalog values ('Free',3,1,1,5000,false),('Pro',10,5,5,30000,true),('Agency',40,25,25,100000,true);
create table public.subscriptions(
 workspace_id uuid primary key references public.workspaces on delete cascade,
 tier text not null default 'Free' references public.plan_catalog, customer text unique, subscription text unique,
 state text not null default 'free', updated_at timestamptz default now());
create index subscriptions_tier on public.subscriptions(tier);
create table public.report_brand(
 workspace_id uuid primary key references public.workspaces on delete cascade,
 settings jsonb not null check(octet_length(settings::text)<300000));
create table public.report_schedules(
 id uuid primary key default gen_random_uuid(),workspace_id uuid not null references public.workspaces on delete cascade,
 source text not null check(source='local' or source ~ '^act_[0-9]+$'),cadence text not null check(cadence in ('daily','weekly','monthly')),
 recipient text check(recipient is null or (length(recipient)<=254 and recipient ~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+[.][A-Za-z]{2,}$')),
 next_at timestamptz not null, enabled boolean default true not null,
 lease uuid,locked_until timestamptz, last_at timestamptz,last_status text,created_at timestamptz default now());
create index schedules_workspace on public.report_schedules(workspace_id);
create index schedules_due on public.report_schedules(next_at) where enabled;
create table public.report_runs(
 id uuid primary key default gen_random_uuid(),workspace_id uuid not null references public.workspaces on delete cascade,
 schedule_id uuid references public.report_schedules on delete set null, scheduled_at timestamptz not null,
 created_at timestamptz not null default now(),status text not null,source text not null, snapshot jsonb, unique(schedule_id,scheduled_at));
create index runs_workspace on public.report_runs(workspace_id,created_at desc);
create table public.service_pulse(id int primary key check(id=1), database_at timestamptz, worker_at timestamptz, error_count integer default 0);
insert into public.service_pulse(id,database_at) values(1,now());
do $$
declare tab text;
begin
 foreach tab in array array['plan_catalog','subscriptions','report_brand','report_schedules','report_runs','service_pulse'] loop
 execute format('alter table public.%I enable row level security',tab);
 execute format('revoke all on public.%I from public,anon,authenticated',tab);
 execute format('grant all on public.%I to service_role',tab);
 end loop;
end $$;
grant select on public.plan_catalog,public.report_brand,public.report_runs,public.service_pulse to authenticated;
grant select(workspace_id,tier,state,updated_at) on public.subscriptions to authenticated;
grant select on public.report_schedules to authenticated;
grant insert,update(settings) on public.report_brand to authenticated;
create policy catalog_read on public.plan_catalog for select to authenticated using(true);
create policy pulse_read on public.service_pulse for select to authenticated using(true);
create policy tier_read on public.subscriptions for select to authenticated using(workspace_id in(select id from public.workspaces));
create policy run_read on public.report_runs for select to authenticated using(workspace_id in(select id from public.workspaces));
create policy schedule_read on public.report_schedules for select to authenticated using(workspace_id in(select id from public.workspaces where owner_id=(select auth.uid())));
create policy brand_read on public.report_brand for select to authenticated using(workspace_id in(select id from public.workspaces));
create policy brand_add on public.report_brand for insert to authenticated with check(workspace_id in(select id from public.workspaces where owner_id=(select auth.uid()) or mcs_private.my_role(id)='Admin'));
create policy brand_edit on public.report_brand for update to authenticated using(workspace_id in(select id from public.workspaces where owner_id=(select auth.uid()) or mcs_private.my_role(id)='Admin'));
create function mcs_private.entitlements(w uuid) returns public.plan_catalog language sql stable security definer set search_path='' as $$
 select p from public.plan_catalog p where code=coalesce((select tier from public.subscriptions where workspace_id=w and state in ('active','trialing')),'Free')
$$;
revoke all on function mcs_private.entitlements(uuid) from public,anon,authenticated;
grant execute on function mcs_private.entitlements(uuid) to service_role;
create function mcs_private.enforce_limit() returns trigger language plpgsql security definer set search_path='' as $$
declare w uuid:=new.workspace_id;p public.plan_catalog;
begin
 perform pg_advisory_xact_lock(hashtextextended(w::text,42));
 p:=mcs_private.entitlements(w);
 if tg_table_name in ('workspace_members','workspace_invites') then
 if 1+(select count(*) from public.workspace_members where workspace_id=w)+(select count(*) from public.workspace_invites where workspace_id=w and expires_at>now())>p.seats then raise exception 'Seat limit reached. Cancel unused invitations or change plan.';end if;
 elsif tg_table_name='meta_accounts' then
 if (select count(*) from public.meta_accounts where workspace_id=w)>p.accounts then raise exception 'Meta account limit reached';end if;
 elsif tg_table_name='report_schedules' then
 if new.recipient is not null and not p.email then raise exception 'Email requires a paid plan';end if;
 if (select count(*) from public.report_schedules where workspace_id=w)>p.schedules then raise exception 'Schedule limit reached';end if;
 end if;
 return new;
end $$;
revoke all on function mcs_private.enforce_limit() from public,anon,authenticated;
create trigger enforce_members after insert on public.workspace_members for each row execute function mcs_private.enforce_limit();
create trigger enforce_invitations after insert on public.workspace_invites for each row execute function mcs_private.enforce_limit();
create trigger enforce_accounts after insert on public.meta_accounts for each row execute function mcs_private.enforce_limit();
create trigger enforce_schedules after insert on public.report_schedules for each row execute function mcs_private.enforce_limit();
create function mcs_private.import_limit() returns trigger language plpgsql security definer set search_path='' as $$
declare w uuid;
begin
 for w in select distinct workspace_id from incoming order by workspace_id loop
 perform pg_advisory_xact_lock(hashtextextended(w::text,43));
 if (select count(*) from public.daily_ad_insights where workspace_id=w)>(mcs_private.entitlements(w)).import_rows then raise exception 'Imported row limit reached. Shorten the date range or change plan.';end if;
 end loop;
 return null;
end $$;
revoke all on function mcs_private.import_limit() from public,anon,authenticated;
create trigger enforce_reports after insert on public.daily_ad_insights referencing new table as incoming for each statement execute function mcs_private.import_limit();
create function mcs_private.usage_summary(w uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select from public.workspaces where id=w and owner_id=auth.uid()) and mcs_private.my_role(w) is null then raise exception 'Workspace access denied'; end if;
 return jsonb_build_object('plan',to_jsonb(mcs_private.entitlements(w)),
 'seats',1+(select count(*) from public.workspace_members where workspace_id=w)+(select count(*) from public.workspace_invites where workspace_id=w and expires_at>now()),
 'accounts',(select count(*) from public.meta_accounts where workspace_id=w),
 'schedules',(select count(*) from public.report_schedules where workspace_id=w),
 'import_rows',(select count(*) from public.daily_ad_insights where workspace_id=w),
 'ai',coalesce((select attempts from mcs_private.ai_usage where user_id=auth.uid() and used_on=(now() at time zone 'UTC')::date),0));
end $$;
revoke all on function mcs_private.usage_summary(uuid) from public,anon;
grant execute on function mcs_private.usage_summary(uuid) to authenticated;
create function public.plan_usage(w uuid) returns jsonb language sql security invoker set search_path='' as $$ select mcs_private.usage_summary(w) $$;
revoke all on function public.plan_usage(uuid) from public,anon;
grant execute on function public.plan_usage(uuid) to authenticated;
create function mcs_private.guard_subscription() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from public.subscriptions where workspace_id=old.id and subscription is not null and state not in ('canceled','incomplete_expired')) then raise exception 'Cancel the active subscription before deleting this workspace.';end if;
 return old;
end $$;
revoke all on function mcs_private.guard_subscription() from public,anon,authenticated;
create trigger guard_subscription before delete on public.workspaces for each row execute function mcs_private.guard_subscription();
create function public.claim_reports() returns setof public.report_schedules language sql security invoker set search_path='' as $$
 update public.report_schedules s set lease=gen_random_uuid(),locked_until=now()+interval '5 minutes'
 where id in(select id from public.report_schedules where enabled and next_at<=now() and (locked_until is null or locked_until<now()) order by next_at limit 4 for update skip locked) returning s.*
$$;
create function public.finish_report(job uuid,token uuid,result text,report jsonb) returns boolean language plpgsql security invoker set search_path='' set timezone='UTC' as $$
declare s public.report_schedules; next_time timestamptz;
begin
 select * into s from public.report_schedules where id=job and lease=token for update;
 if not found then return false;end if;
 insert into public.report_runs(workspace_id,schedule_id,scheduled_at,status,source,snapshot) values(s.workspace_id,s.id,s.next_at,result,s.source,report);
 next_time:=s.next_at;
 loop
 next_time:=next_time+case s.cadence when 'daily' then interval '1 day' when 'weekly' then interval '1 week' else interval '1 month' end;
 exit when next_time>now();
 end loop;
 update public.report_schedules set last_at=now(),last_status=result,next_at=next_time,lease=null,locked_until=null where id=job;
 return true;
end $$;
revoke all on function public.claim_reports(),public.finish_report(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.claim_reports(),public.finish_report(uuid,uuid,text,jsonb) to service_role;
grant select on public.daily_ad_insights to service_role;
create table mcs_private.report_ticks(ticket uuid primary key,expires timestamptz);
alter table mcs_private.report_ticks enable row level security;
revoke all on mcs_private.report_ticks from public,anon,authenticated;
grant select,delete on mcs_private.report_ticks to service_role;
create function public.start_report_tick(t uuid) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 delete from mcs_private.report_ticks where ticket=t and expires>now();
 if not found then return false;end if;
 update public.service_pulse set worker_at=now() where id=1;
 return true;
end $$;
revoke all on function public.start_report_tick(uuid) from public,anon,authenticated;
grant execute on function public.start_report_tick(uuid) to service_role;
create function mcs_private.report_tick() returns void language plpgsql security invoker set search_path='' as $$
declare t uuid:=gen_random_uuid();
begin
 update public.service_pulse set database_at=now() where id=1;
 delete from mcs_private.report_ticks where expires<now();
 delete from public.report_runs where created_at<now()-interval '90 days';
 if exists(select from public.service_pulse where worker_at is null or worker_at<now()-interval '25 minutes') or exists(select from public.report_schedules where enabled and next_at<=now() and (locked_until is null or locked_until<now())) then
 insert into mcs_private.report_ticks values(t,now()+interval '3 minutes');
 perform net.http_post(url:='https://hskonedcdmvmjwiyqjrt.supabase.co/functions/v1/operations',headers:='{"Content-Type":"application/json"}'::jsonb,body:=jsonb_build_object('action','tick','ticket',t),timeout_milliseconds:=100000);
 end if;
end $$;
revoke all on function mcs_private.report_tick() from public,anon,authenticated;
