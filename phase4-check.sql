begin;
do $$
declare a uuid:=gen_random_uuid();b uuid:=gen_random_uuid();c uuid:=gen_random_uuid();w uuid:=gen_random_uuid();s uuid; j record;
begin
insert into auth.users(id,email) values(a,a::text||'@example.invalid'),(b,b::text||'@example.invalid'),(c,c::text||'@example.invalid');
insert into public.workspaces(id,name,owner_id) values(w,'temporary',a);
set local role authenticated;
perform set_config('request.jwt.claim.sub',a::text,true);
insert into public.workspace_members values(w,b,'Admin'),(w,c,'Client Viewer');
begin
 insert into public.workspace_invites(workspace_id,email,role)values(w,'test@example.invalid','Analyst');
 raise exception 'seat overrun';
exception when raise_exception then if sqlerrm not like 'Seat limit%' then raise;end if;end;
if public.plan_usage(w)->>'seats'<>'3' then raise exception 'usage';end if;
begin
 insert into public.daily_ad_insights select w,'local',n::text,current_date,'{}'::jsonb from generate_series(1,5001)n;
 raise exception 'row limit bypassed';
exception when raise_exception then if sqlerrm not like 'Imported row%' then raise;end if;end;
perform set_config('request.jwt.claim.sub',b::text,true);
insert into public.report_brand values(w,'{"agency":"Test"}');
perform public.save_report_brand(w,'{"agency":"Updated"}');
begin
 update public.subscriptions set tier='Agency' where workspace_id=w;
 raise exception 'billing write allowed';
exception when insufficient_privilege then null;end;
perform set_config('request.jwt.claim.sub',c::text,true);
update public.report_brand set settings='{}' where workspace_id=w;
if found then raise exception 'viewer edited';end if;
reset role;set local role service_role;
insert into public.report_schedules(workspace_id,source,cadence,next_at)values(w,'local','daily',now()-interval '1 minute') returning id into s;
begin
insert into public.report_schedules(workspace_id,source,cadence,next_at)values(w,'local','weekly',now());
raise exception 'quota failed';
exception when raise_exception then if sqlerrm not like 'Schedule limit%' then raise;end if;end;
select * into j from public.claim_reports() where id=s;
if j.lease is null or not public.finish_report(s,j.lease,'Archived','{}') then raise exception 'job failed';end if;
if public.finish_report(s,j.lease,'Duplicate','{}') then raise exception 'duplicate';end if;
insert into public.subscriptions(workspace_id,tier,state)values(w,'Pro','active');
insert into public.report_schedules(workspace_id,source,cadence,next_at,recipient)values(w,'local','weekly',now(),'sample@example.invalid');
update public.subscriptions set state='canceled',tier='Free' where workspace_id=w;
if exists(select from public.report_schedules where workspace_id=w and enabled and recipient is not null) then raise exception 'downgrade';end if;
if not public.checkout_guard(w) or public.checkout_guard(w) then raise exception 'checkout concurrency';end if;
reset role;set local role authenticated;
perform set_config('request.jwt.claim.sub',c::text,true);
if exists(select from public.report_schedules where workspace_id=w) or not exists(select from public.report_runs where workspace_id=w) then raise exception 'report grants';end if;
perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
if exists(select from public.report_runs where workspace_id=w) or exists(select from public.report_brand where workspace_id=w) then raise exception 'tenant leak';end if;
reset role;
end $$;
select 'passed' as commercial_checks;
rollback;
