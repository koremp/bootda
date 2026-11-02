-- Deletes only transaction-local synthetic fixtures; rollback restores everything.
begin;
insert into auth.users(id) values('9848fc90-4408-4fae-acdd-897b70d49d01'),('9848fc90-4408-4fae-acdd-897b70d49d02');
insert into auth.sessions(id,user_id,created_at,updated_at) values('9848fc90-4408-4fae-acdd-897b70d49d11','9848fc90-4408-4fae-acdd-897b70d49d01',now(),now()),('9848fc90-4408-4fae-acdd-897b70d49d12','9848fc90-4408-4fae-acdd-897b70d49d02',now(),now());
insert into public.applications(user_id,record_key,data) values('9848fc90-4408-4fae-acdd-897b70d49d01',repeat('a',64),'{"company":"Synthetic deletion test","position":"Developer"}'),('9848fc90-4408-4fae-acdd-897b70d49d02',repeat('a',64),'{"company":"Other synthetic user","position":"Developer"}');
insert into public.application_sync_batches(user_id,batch_id,result) values('9848fc90-4408-4fae-acdd-897b70d49d01','9848fc90-4408-4fae-acdd-897b70d49d21','{}');
set local role authenticated;
select set_config('request.jwt.claim.sub','9848fc90-4408-4fae-acdd-897b70d49d01',true);
select set_config('request.jwt.claims','{"sub":"9848fc90-4408-4fae-acdd-897b70d49d01","session_id":"9848fc90-4408-4fae-acdd-897b70d49d11","role":"authenticated"}',true);
do $$
begin
 begin
  perform public.delete_own_account('9848fc90-4408-4fae-acdd-897b70d49d02','탈퇴');
  raise exception 'Other account deletion accepted';
 exception when insufficient_privilege then null; end;
 begin
  perform public.delete_own_account('9848fc90-4408-4fae-acdd-897b70d49d01','wrong');
  raise exception 'Missing confirmation accepted';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claims','{"session_id":"9848fc90-4408-4fae-acdd-897b70d49d12"}',true);
 begin
  perform public.delete_own_account('9848fc90-4408-4fae-acdd-897b70d49d01','탈퇴');
  raise exception 'Other account session accepted';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claims','{"session_id":"9848fc90-4408-4fae-acdd-897b70d49d11"}',true);
 perform public.delete_own_account('9848fc90-4408-4fae-acdd-897b70d49d01','탈퇴');
 if (select count(*) from public.applications)<>0 or (select count(*) from public.application_sync_batches)<>0 then raise exception 'Owned records remain'; end if;
 begin
  perform public.delete_own_account('9848fc90-4408-4fae-acdd-897b70d49d01','탈퇴');
  raise exception 'Deleted session accepted';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$
begin
 if exists(select from auth.users where id='9848fc90-4408-4fae-acdd-897b70d49d01') then raise exception 'Account remains'; end if;
 if exists(select from auth.sessions where user_id='9848fc90-4408-4fae-acdd-897b70d49d01') then raise exception 'Sessions remain'; end if;
 if not exists(select from auth.users where id='9848fc90-4408-4fae-acdd-897b70d49d02') or not exists(select from public.applications where user_id='9848fc90-4408-4fae-acdd-897b70d49d02') then raise exception 'Other account affected'; end if;
end $$;
set local role anon;
do $$
begin
 begin
  perform public.delete_own_account('9848fc90-4408-4fae-acdd-897b70d49d02','탈퇴');
  raise exception 'Anonymous deletion accepted';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
select 'PASS: own account/session/data cascade, other account isolation, confirmation, revoked session and anonymous rejection' as verification;
rollback;
