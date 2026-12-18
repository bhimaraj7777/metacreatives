begin;
do $$
declare u uuid:=gen_random_uuid(); other_id uuid:=gen_random_uuid(); w uuid:=gen_random_uuid(); j uuid; r uuid; t uuid:=gen_random_uuid();
begin
insert into auth.users(id,email) values(u,u::text||'@example.invalid'),(other_id,other_id::text||'@example.invalid');
insert into public.workspaces(id,name,owner_id) values(w,'temporary sync test',u);
set local role service_role;
if length(public.mcs_key()) is distinct from 64 then raise exception 'key unavailable';end if;
insert into mcs_private.ticks values(t,now()+interval '1 minute');
if not public.consume_tick(t) or public.consume_tick(t) then raise exception 'bad ticket';end if;
insert into public.meta_connections(user_id,cipher) values(u,'dummy') returning revision into r;
insert into public.meta_accounts(workspace_id,user_id,account,name,currency,zone) values(w,u,'act_1','temporary','INR','Asia/Kolkata');
j:=public.claim_meta(w,'act_1',u,false);
if j is null or public.claim_meta(w,'act_1',u,true) is not null then raise exception 'concurrent job';end if;
if not public.finish_meta(w,'act_1',u,j,r,current_date,current_date,jsonb_build_array(jsonb_build_object('id','test','day',current_date)),null) then raise exception 'failed commit'; end if;
j:=public.claim_meta(w,'act_1',u,true);
perform public.finish_meta(w,'act_1',u,j,null,null,null,'[]','Reconnect Meta');
if exists(select from public.meta_accounts where workspace_id=w and next_run is not null) then raise exception 'expiry';end if;
reset role;
set local role authenticated;
perform set_config('request.jwt.claim.sub',u::text,true);
if jsonb_array_length(public.meta_report(w,'act_1'))<>1 or public.read_report(w)<>'[]' then raise exception 'missing data'; end if;
perform set_config('request.jwt.claim.sub',other_id::text,true);
if public.meta_report(w,'act_1')<>'[]' or exists(select from public.meta_accounts where workspace_id=w) then raise exception 'leak';end if;
if has_function_privilege('authenticated','public.mcs_key()','execute') then raise exception 'key permissions'; end if;
reset role;
end $$;
select jobname,schedule,active from cron.job where jobname='creative-score-meta';
rollback;
