create table public.workspaces (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null default auth.uid() references auth.users on delete cascade,
 name text not null, unique(owner_id,name)
);
alter table public.workspaces enable row level security;
create policy own on public.workspaces for all to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());
grant select,insert,delete on public.workspaces to authenticated;
create table public.workspace_members(workspace_id uuid references public.workspaces on delete cascade,user_id uuid references auth.users on delete cascade,role text not null check(role in ('Admin','Performance Marketer','Analyst','Client Viewer')),primary key(workspace_id,user_id));
alter table public.workspace_members enable row level security;
create policy manage on public.workspace_members for all to authenticated using(workspace_id in (select id from public.workspaces)) with check(workspace_id in (select id from public.workspaces));
create policy self_read on public.workspace_members for select to authenticated using(user_id=auth.uid());
grant select,insert,update,delete on public.workspace_members to authenticated;
create table public.meta_connections(user_id uuid primary key references auth.users on delete cascade,cipher text not null);
alter table public.meta_connections enable row level security;
revoke all on public.meta_connections from anon,authenticated;
grant all on public.meta_connections to service_role;
create table public.daily_ad_insights(workspace_id uuid references public.workspaces on delete cascade,account text not null,ad text not null,day date not null,metrics jsonb not null,primary key(workspace_id,account,ad,day));
alter table public.daily_ad_insights enable row level security;
grant select,insert,update,delete on public.daily_ad_insights to authenticated;
create policy owner_access on public.daily_ad_insights for all to authenticated using(workspace_id in(select id from public.workspaces)) with check(workspace_id in(select id from public.workspaces));
create policy member_read on public.daily_ad_insights for select to authenticated using(workspace_id in(select workspace_id from public.workspace_members where user_id=auth.uid()));
create policy editor on public.daily_ad_insights for all to authenticated using(workspace_id in(select workspace_id from public.workspace_members where user_id=auth.uid() and role in ('Admin','Performance Marketer'))) with check(workspace_id in(select workspace_id from public.workspace_members where user_id=auth.uid() and role in ('Admin','Performance Marketer')));


create schema if not exists mcs_private;
revoke all on schema mcs_private from public;
grant usage on schema mcs_private to authenticated;
create function mcs_private.my_role(w uuid) returns text
language sql stable security definer set search_path='' as $$
 select role from public.workspace_members where workspace_id=w and user_id=auth.uid()
$$;
revoke all on function mcs_private.my_role(uuid) from public;
grant execute on function mcs_private.my_role(uuid) to authenticated;
create policy shared_workspace on public.workspaces for select to authenticated using (mcs_private.my_role(id) is not null);
revoke all on public.workspaces,public.workspace_members,public.daily_ad_insights from public,anon,authenticated;
grant select,delete,insert,update(name) on public.workspaces to authenticated;
grant select,delete,insert,update(role) on public.workspace_members to authenticated;
grant select,insert,delete,update(metrics) on public.daily_ad_insights to authenticated;
alter table public.workspaces add constraint valid_name check(length(trim(name)) between 1 and 100) not valid;
drop policy manage on public.workspace_members;
create policy manage on public.workspace_members for all to authenticated
 using(workspace_id in(select id from public.workspaces where owner_id=auth.uid()))
 with check(workspace_id in(select id from public.workspaces where owner_id=auth.uid()));
drop policy owner_access on public.daily_ad_insights;
create policy owner_access on public.daily_ad_insights for all to authenticated
 using(workspace_id in(select id from public.workspaces where owner_id=auth.uid()))
 with check(workspace_id in(select id from public.workspaces where owner_id=auth.uid()));
create index members_by_user on public.workspace_members(user_id,workspace_id);
create table public.workspace_invites(
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces on delete cascade,
 email text not null check(email=lower(trim(email)) and length(email) between 3 and 254),
 role text not null check(role in ('Admin','Performance Marketer','Analyst','Client Viewer')),
 expires_at timestamptz not null default now()+interval '7 days',
 unique(workspace_id,email)
);
alter table public.workspace_invites enable row level security;
revoke all on public.workspace_invites from public,anon,authenticated;
grant select,insert(workspace_id,email,role),delete on public.workspace_invites to authenticated;
create policy invite_owner on public.workspace_invites for all to authenticated
 using(workspace_id in(select id from public.workspaces where owner_id=auth.uid()))
 with check(workspace_id in(select id from public.workspaces where owner_id=auth.uid()));
create function public.accept_workspace_invite(code uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare invitation public.workspace_invites;
begin
 delete from public.workspace_invites where id=code and expires_at>now()
 and email=(select lower(email) from auth.users where id=auth.uid() and email_confirmed_at is not null)
 returning * into invitation;
 if not found then raise exception 'Invalid or expired invitation for this email'; end if;
 insert into public.workspace_members values(invitation.workspace_id,auth.uid(),invitation.role);
 return invitation.workspace_id;
end $$;
revoke all on function public.accept_workspace_invite(uuid) from public,anon;
grant execute on function public.accept_workspace_invite(uuid) to authenticated;
create function public.replace_report(w uuid, payload jsonb, unit text) returns void language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select from public.workspaces where id=w and (owner_id=auth.uid() or mcs_private.my_role(w) in ('Admin','Performance Marketer'))) then raise exception 'No write access'; end if;
 if unit is null or unit !~ '^[A-Z]{3}$' or payload is null or jsonb_array_length(payload)<1 then raise exception 'Invalid report'; end if;
 perform pg_advisory_xact_lock(hashtextextended(w::text,0));
 delete from public.daily_ad_insights where workspace_id=w and account='local';
 insert into public.daily_ad_insights(workspace_id,account,ad,day,metrics)
 select w,'local',x->>'id',(x->>'day')::date,x||jsonb_build_object('currency',unit) from jsonb_array_elements(payload) x;
end $$;
revoke all on function public.replace_report(uuid,jsonb,text) from public,anon;
grant execute on function public.replace_report(uuid,jsonb,text) to authenticated;

create function public.read_report(w uuid) returns jsonb language sql stable security invoker set search_path='' as $$
select coalesce(jsonb_agg(metrics order by day,ad),'[]'::jsonb) from public.daily_ad_insights where workspace_id=w and account='local'
$$;
revoke all on function public.read_report(uuid) from public,anon;
grant execute on function public.read_report(uuid) to authenticated;
