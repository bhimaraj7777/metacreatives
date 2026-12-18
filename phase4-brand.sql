create function public.save_report_brand(w uuid,b jsonb) returns void language sql security invoker set search_path='' as $$
insert into public.report_brand(workspace_id,settings) values(w,b) on conflict(workspace_id) do update set settings=excluded.settings
$$;
revoke all on function public.save_report_brand(uuid,jsonb) from public,anon;
grant execute on function public.save_report_brand(uuid,jsonb) to authenticated;
