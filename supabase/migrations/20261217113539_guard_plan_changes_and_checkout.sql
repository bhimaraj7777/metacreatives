create function mcs_private.resume_limits() returns trigger language plpgsql security definer set search_path='' as $$
declare p public.plan_catalog;
begin
 if new.enabled and not old.enabled then
 perform pg_advisory_xact_lock(hashtextextended(new.workspace_id::text,42));
 p:=mcs_private.entitlements(new.workspace_id);
 if (new.recipient is not null and not p.email) or (select count(*) from public.report_schedules where workspace_id=new.workspace_id and enabled)>p.schedules then raise exception 'Check your schedule limit';end if;
 end if;
 return new;
end $$;
revoke all on function mcs_private.resume_limits() from public,anon,authenticated;
create trigger enforce_resume after update of enabled on public.report_schedules for each row execute function mcs_private.resume_limits();
create function mcs_private.meta_resume_limit() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.hours>0 and old.hours=0 then
 perform pg_advisory_xact_lock(hashtextextended(new.workspace_id::text,42));
 if (select count(*) from public.meta_accounts where workspace_id=new.workspace_id and hours>0)>(mcs_private.entitlements(new.workspace_id)).accounts then raise exception 'Check your account limit';end if;
 end if;
 return new;
end $$;
revoke all on function mcs_private.meta_resume_limit() from public,anon,authenticated;
create trigger enforce_meta_resume after update of hours on public.meta_accounts for each row execute function mcs_private.meta_resume_limit();
alter table public.subscriptions add column checkout_until timestamptz;
create function public.checkout_guard(w uuid) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 update public.subscriptions set checkout_until=now()+interval '45 seconds' where workspace_id=w and (checkout_until is null or checkout_until<now()) and (subscription is null or state in ('canceled','incomplete_expired'));
 return found;
end $$;
revoke all on function public.checkout_guard(uuid) from public,anon,authenticated;
grant execute on function public.checkout_guard(uuid) to service_role;
