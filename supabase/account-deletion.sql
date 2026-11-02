-- Self-service deletion. Elevated privileges are limited to a non-exposed schema.
create schema if not exists job_ledger_private;
revoke all on schema job_ledger_private from public,anon;
grant usage on schema job_ledger_private to authenticated;
create function job_ledger_private.delete_own_account(p_expected_user_id uuid, p_confirmation text)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); session_claim text := auth.jwt()->>'session_id';
begin
 if uid is null or p_expected_user_id is distinct from uid or p_confirmation is distinct from '탈퇴' then
  raise exception 'Account confirmation required' using errcode='42501';
 end if;
 if session_claim is null or session_claim !~ '^[0-9a-fA-F-]{36}$' then
  raise exception 'Active login required' using errcode='42501';
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text,0));
 if not exists(select 1 from auth.sessions where id=session_claim::uuid and user_id=uid and (not_after is null or not_after>now())) then
  raise exception 'Active login required' using errcode='42501';
 end if;
 -- Revokes refresh sessions/identities and application records by existing FKs.
 -- Never accepts an arbitrary deletion target from the caller.
 delete from auth.users where id=uid;
 if not found then raise exception 'Account not found' using errcode='42501'; end if;
end;
$$;
revoke all on function job_ledger_private.delete_own_account(uuid,text) from public,anon;
grant execute on function job_ledger_private.delete_own_account(uuid,text) to authenticated;
create function public.delete_own_account(p_expected_user_id uuid,p_confirmation text)
returns void language sql security invoker set search_path = '' as $$
 select job_ledger_private.delete_own_account(p_expected_user_id,p_confirmation);
$$;
revoke all on function public.delete_own_account(uuid,text) from public,anon;
grant execute on function public.delete_own_account(uuid,text) to authenticated;
