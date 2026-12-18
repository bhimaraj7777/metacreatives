begin;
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
commit;
