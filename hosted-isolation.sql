begin;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); w uuid:=gen_random_uuid(); code uuid; n int;
begin
insert into auth.users(id,email,email_confirmed_at) values(a,a::text||'@example.invalid',now()),(b,b::text||'@example.invalid',now());
set local role authenticated;
perform set_config('request.jwt.claim.sub',a::text,true);
insert into public.workspaces(id,name) values(w,'Temporary isolation check');
perform public.replace_report(w,'[{"id":"synthetic","day":"2026-01-01","spend":123}]','INR');
if jsonb_array_length(public.read_report(w))<>1 then raise exception 'owner read failed';end if;
insert into public.workspace_invites(workspace_id,email,role) values(w,b::text||'@example.invalid','Client Viewer') returning id into code;
perform set_config('request.jwt.claim.sub',b::text,true);
if exists(select from public.workspaces where id=w) or public.read_report(w)<>'[]'::jsonb then raise exception 'foreign data visible';end if;
perform public.accept_workspace_invite(code);
if jsonb_array_length(public.read_report(w))<>1 then raise exception 'viewer read failed';end if;
delete from public.daily_ad_insights where workspace_id=w;
get diagnostics n=row_count;
if n<>0 then raise exception 'viewer delete allowed';end if;
begin
perform public.replace_report(w,'[{"id":"bad","day":"2026-01-01"}]','INR');
raise exception 'viewer write allowed';
exception when raise_exception then if sqlerrm<>'No write access' then raise; end if;end;
perform set_config('request.jwt.claim.sub',a::text,true);
update public.workspace_members set role='Admin' where workspace_id=w and user_id=b;
perform set_config('request.jwt.claim.sub',b::text,true);
perform public.replace_report(w,'[{"id":"synthetic2","day":"2026-01-02"}]','USD');
perform set_config('request.jwt.claim.sub',a::text,true);
delete from public.workspace_members where workspace_id=w and user_id=b;
perform set_config('request.jwt.claim.sub',b::text,true);
if public.read_report(w)<>'[]'::jsonb then raise exception 'revocation failed';end if;
reset role;
end $$;
select 'passed' as isolation_checks;
rollback;
