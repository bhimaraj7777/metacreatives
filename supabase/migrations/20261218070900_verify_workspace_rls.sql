-- Check the existing tenant boundary without changing application data or policies.
do $$
declare
  relation_name text;
begin
  foreach relation_name in array array[
    'workspaces', 'workspace_members', 'daily_ad_insights',
    'meta_accounts', 'report_schedules', 'report_runs'
  ] loop
    if not exists (
      select 1 from pg_catalog.pg_class
      where relnamespace = 'public'::regnamespace
        and relname = relation_name and relrowsecurity
    ) then
      raise exception 'Expected public.% to exist with row security enabled', relation_name;
    end if;
  end loop;
end $$;
