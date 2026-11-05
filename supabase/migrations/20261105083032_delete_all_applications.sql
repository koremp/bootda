create function public.delete_all_applications(p_snapshot text)
returns bigint language plpgsql security invoker set search_path = '' as $$
declare
  uid uuid := auth.uid();
  expected_count bigint;
  removed_count bigint;
  matches boolean;
begin
  if uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text, 0));
  with snapshot as materialized (
    select record_key, revision from public.applications where user_id = uid
  ), fingerprint as (
    select count(*) as total,
      encode(sha256(convert_to(coalesce(string_agg(record_key || ':' || revision, ',' order by record_key collate "C"), ''), 'UTF8')), 'hex') = p_snapshot as matches
    from snapshot
  ), removed as (
    delete from public.applications as application
    using snapshot, fingerprint
    where fingerprint.matches and application.user_id = uid
      and application.record_key = snapshot.record_key and application.revision = snapshot.revision
    returning 1
  )
  select total, fingerprint.matches, (select count(*) from removed)
    into expected_count, matches, removed_count from fingerprint;

  if matches is distinct from true or expected_count <> removed_count then
    raise exception 'Records changed; reload' using errcode = '40001';
  end if;
  return removed_count;
end;
$$;
revoke all on function public.delete_all_applications(text) from public, anon;
grant execute on function public.delete_all_applications(text) to authenticated;
