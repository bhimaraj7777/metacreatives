create table mcs_private.ai_usage(
 user_id uuid primary key references auth.users on delete cascade,
 used_on date not null, attempts integer not null, last_request timestamptz not null
);
alter table mcs_private.ai_usage enable row level security;
revoke all on mcs_private.ai_usage from public,anon,authenticated;
grant select,insert,update on mcs_private.ai_usage to service_role;
create function public.reserve_analysis(w uuid,u uuid) returns boolean language plpgsql security invoker set search_path='' as $$
declare today date:=(now() at time zone 'UTC')::date;
begin
 if not exists(select from public.workspaces where id=w and owner_id=u) then return false;end if;
 insert into mcs_private.ai_usage as x values(u,today,1,now())
 on conflict(user_id) do update set used_on=today, attempts=case when x.used_on=today then x.attempts+1 else 1 end,last_request=now()
 where (x.used_on<>today or x.attempts<20) and x.last_request<=now()-interval '10 seconds';
 return found;
end $$;
revoke all on function public.reserve_analysis(uuid,uuid) from public,anon,authenticated;
grant execute on function public.reserve_analysis(uuid,uuid) to service_role;
