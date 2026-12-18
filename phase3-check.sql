begin;
do $$
declare u uuid:=gen_random_uuid();w uuid:=gen_random_uuid();v uuid:=gen_random_uuid();
begin
insert into auth.users(id,email) values(u,u::text||'@example.invalid');
insert into public.workspaces(id,name,owner_id)values(w,'temp ai',u);
set local role service_role;
if public.reserve_analysis(w,v) then raise exception 'wrong owner';end if;
if not public.reserve_analysis(w,u) then raise exception 'owner denied';end if;
if public.reserve_analysis(w,u) then raise exception 'rate limit';end if;
update mcs_private.ai_usage set attempts=20,last_request=now()-interval '1 hour' where user_id=u;
if public.reserve_analysis(w,u) then raise exception 'quota';end if;
if has_function_privilege('authenticated','public.reserve_analysis(uuid,uuid)','execute') then raise exception 'permissions';end if;
reset role;
end $$;
select 'passed' as ai_access;
rollback;
