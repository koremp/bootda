begin;
insert into auth.users(id) values
  ('a152652d-6056-4b31-b981-f03eb5402871'),
  ('a152652d-6056-4b31-b981-f03eb5402872');
insert into public.applications(user_id, record_key, data)
select 'a152652d-6056-4b31-b981-f03eb5402871', lpad(to_hex(i), 64, '0'),
  '{"company":"Test","position":"Developer"}'
from generate_series(1, 5001) as i;
insert into public.applications(user_id, record_key, data) values
  ('a152652d-6056-4b31-b981-f03eb5402872', repeat('a', 64), '{"company":"Other","position":"Developer"}');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a152652d-6056-4b31-b981-f03eb5402871', true);
do $$
declare
  snapshot text;
  removed bigint;
begin
  select encode(sha256(convert_to(string_agg(lpad(to_hex(i), 64, '0') || ':1', ',' order by i), 'UTF8')), 'hex')
    into snapshot from generate_series(1, 5001) as i;

  update public.applications set revision = 2 where record_key = lpad('1', 64, '0');
  begin
    perform public.delete_all_applications(snapshot);
    raise exception 'Stale deletion accepted';
  exception when serialization_failure then null;
  end;
  if (select count(*) from public.applications) <> 5001 then
    raise exception 'Stale deletion removed rows';
  end if;

  update public.applications set revision = 1 where record_key = lpad('1', 64, '0');
  removed := public.delete_all_applications(snapshot);
  if removed <> 5001 or exists (select 1 from public.applications) then
    raise exception 'Whole-ledger deletion failed';
  end if;
end;
$$;
reset role;
do $$
begin
  if (select count(*) from public.applications where user_id = 'a152652d-6056-4b31-b981-f03eb5402872') <> 1 then
    raise exception 'Whole-ledger deletion affected another account';
  end if;
end;
$$;
rollback;
