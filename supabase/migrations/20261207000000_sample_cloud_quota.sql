-- The sample has a small shared budget. It never counts toward private edits.
create function public.stillroom_claim_sample_edit()
returns boolean
language sql
security definer
set search_path = ''
as $$
  with claim as (
    insert into public.stillroom_ai_usage as quota (day, bucket, calls)
    values ((pg_catalog.now() at time zone 'UTC')::date, 'sample', 1)
    on conflict (day, bucket) do update set calls = quota.calls + 1
      where quota.calls < 20
    returning 1
  )
  select exists(select 1 from claim);
$$;

revoke all on function public.stillroom_claim_sample_edit() from public, anon, authenticated;
grant execute on function public.stillroom_claim_sample_edit() to service_role;
