alter function public.accept_workspace_invite(uuid) set schema mcs_private;
create function public.accept_workspace_invite(code uuid) returns uuid language sql security invoker set search_path='' as $$
 select mcs_private.accept_workspace_invite(code)
$$;
revoke all on function public.accept_workspace_invite(uuid) from public,anon;
grant execute on function public.accept_workspace_invite(uuid) to authenticated;
create policy server_only on public.meta_connections for all to authenticated using(false) with check(false);
drop policy own on public.workspaces;
drop policy shared_workspace on public.workspaces;
create policy workspace_read on public.workspaces for select to authenticated using(owner_id=(select auth.uid()) or mcs_private.my_role(id) is not null);
create policy workspace_create on public.workspaces for insert to authenticated with check(owner_id=(select auth.uid()));
create policy workspace_edit on public.workspaces for update to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create policy workspace_delete on public.workspaces for delete to authenticated using(owner_id=(select auth.uid()));
drop policy manage on public.workspace_members;
drop policy self_read on public.workspace_members;
create policy team_read on public.workspace_members for select to authenticated using(user_id=(select auth.uid()) or workspace_id in (select id from public.workspaces where owner_id=(select auth.uid())));
create policy team_add on public.workspace_members for insert to authenticated with check(workspace_id in (select id from public.workspaces where owner_id=(select auth.uid())));
create policy team_change on public.workspace_members for update to authenticated using(workspace_id in (select id from public.workspaces where owner_id=(select auth.uid())));
create policy team_remove on public.workspace_members for delete to authenticated using(workspace_id in (select id from public.workspaces where owner_id=(select auth.uid())));
alter policy invite_owner on public.workspace_invites using(workspace_id in (select id from public.workspaces where owner_id=(select auth.uid()))) with check(workspace_id in (select id from public.workspaces where owner_id=(select auth.uid())));
drop policy owner_access on public.daily_ad_insights;
drop policy editor on public.daily_ad_insights;
drop policy member_read on public.daily_ad_insights;
create policy reports_read on public.daily_ad_insights for select to authenticated using(workspace_id in (select id from public.workspaces));
create policy reports_add on public.daily_ad_insights for insert to authenticated with check(workspace_id in (select id from public.workspaces where owner_id=(select auth.uid()) or mcs_private.my_role(id) in ('Admin','Performance Marketer')));
create policy reports_edit on public.daily_ad_insights for update to authenticated using(workspace_id in (select id from public.workspaces where owner_id=(select auth.uid()) or mcs_private.my_role(id) in ('Admin','Performance Marketer')));
create policy reports_delete on public.daily_ad_insights for delete to authenticated using(workspace_id in (select id from public.workspaces where owner_id=(select auth.uid()) or mcs_private.my_role(id) in ('Admin','Performance Marketer')));
