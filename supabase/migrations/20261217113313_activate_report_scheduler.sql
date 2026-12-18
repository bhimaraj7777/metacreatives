grant execute on function public.read_report(uuid),public.meta_report(uuid,text) to service_role;
create index report_run_cleanup on public.report_runs(created_at);
create function mcs_private.pause_downgrade() returns trigger language plpgsql security definer set search_path='' as $$
declare lim public.plan_catalog;
begin
 lim:=mcs_private.entitlements(new.workspace_id);
 update public.report_schedules set enabled=false where workspace_id=new.workspace_id and ((recipient is not null and not lim.email) or id in (select id from public.report_schedules where workspace_id=new.workspace_id order by created_at,id offset lim.schedules));
 update public.meta_accounts set hours=0,next_run=null where workspace_id=new.workspace_id and account in (select account from public.meta_accounts where workspace_id=new.workspace_id order by account offset lim.accounts);
 return new;
end $$;
revoke all on function mcs_private.pause_downgrade() from public,anon,authenticated;
create trigger adjust_plans after update of tier,state on public.subscriptions for each row execute function mcs_private.pause_downgrade();
select cron.schedule('creative-score-reports','*/5 * * * *','select mcs_private.report_tick()');
select mcs_private.report_tick();
