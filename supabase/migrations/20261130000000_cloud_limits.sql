create table public.stillroom_ai_usage (
  day date not null,
  bucket text not null,
  calls integer not null check (calls >= 1),
  primary key (day, bucket)
);

alter table public.stillroom_ai_usage enable row level security;
revoke all on public.stillroom_ai_usage from public, anon, authenticated;

create function public.stillroom_claim_ai_request(p_user uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (pg_catalog.now() at time zone 'UTC')::date;
begin
  if p_user is null then return false; end if;
  begin
    insert into public.stillroom_ai_usage as quota (day, bucket, calls)
    values (today, p_user::text, 1)
    on conflict (day, bucket) do update set calls = quota.calls + 1
    where quota.calls < 20;
    if not found then raise sqlstate 'SR001'; end if;

    insert into public.stillroom_ai_usage as quota (day, bucket, calls)
    values (today, 'total', 1)
    on conflict (day, bucket) do update set calls = quota.calls + 1
    where quota.calls < 200;
    if not found then raise sqlstate 'SR001'; end if;
  exception when sqlstate 'SR001' then
    return false;
  end;
  return true;
end;
$$;

revoke all on function public.stillroom_claim_ai_request(uuid) from public, anon, authenticated;
grant execute on function public.stillroom_claim_ai_request(uuid) to service_role;
