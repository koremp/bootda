-- Transactional test fixtures: no users or application rows remain after rollback.
begin;
insert into auth.users(id) values ('47948208-5bca-4711-bd33-e5f8d34d41b1'),('47948208-5bca-4711-bd33-e5f8d34d41b2');
set local role authenticated;
select set_config('request.jwt.claim.sub','47948208-5bca-4711-bd33-e5f8d34d41b1',true);
do $$
declare r jsonb; revision_now bigint;
begin
 r:=public.apply_application_changes('import',jsonb_build_array(jsonb_build_object('key',repeat('a',64),'data',jsonb_build_object('company','DB test','position','Developer','status','지원완료','notes','keep memo','history','[]'::jsonb))));
 if (r->>'inserted')::int<>1 then raise exception 'insert failed'; end if;
 r:=public.apply_application_changes('import',jsonb_build_array(jsonb_build_object('key',repeat('a',64),'data',jsonb_build_object('company','Changed company','position','Developer','status','지원완료','notes','overwrite attempt'))));
 if (r->>'inserted')::int<>0 or (select data->>'notes' from public.applications) <> 'keep memo' then raise exception 'dedup/memo failed'; end if;
 r:=public.apply_application_changes('import',jsonb_build_array(jsonb_build_object('key',repeat('a',64),'data',jsonb_build_object('company','DB test','position','Developer','status','면접예정'))),false,true);
 if (r->>'changed')::int<>1 or (select jsonb_array_length(data->'history') from public.applications)<>1 then raise exception 'status history failed'; end if;
 r:=public.apply_application_changes('import',jsonb_build_array(jsonb_build_object('key',repeat('a',64),'data',jsonb_build_object('company','DB test','position','Developer','status','지원완료'))),true,true);
 if (r->>'changed')::int<>0 then raise exception 'certificate status preservation failed'; end if;
 select revision into revision_now from public.applications;
 r:=public.apply_application_changes('mutate',jsonb_build_array(jsonb_build_object('op','put','key',repeat('a',64),'revision',revision_now,'data',jsonb_build_object('company','DB test','position','Developer','status','합격','notes','manual memo'))));
 r:=public.apply_application_changes('import',jsonb_build_array(jsonb_build_object('key',repeat('a',64),'data',jsonb_build_object('company','DB test','position','Developer','status','지원완료'))),false,true);
 if (r->>'conflicts')::int<>1 or (select data->>'status' from public.applications)<>'합격' then raise exception 'manual status overwritten'; end if;
 begin
  perform public.apply_application_changes('mutate',jsonb_build_array(jsonb_build_object('op','delete','key',repeat('a',64),'revision',1)));
  raise exception 'stale edit was accepted';
 exception when serialization_failure then null; end;
 if (select count(*) from public.applications)<>1 then raise exception 'stale edit deleted row'; end if;
 -- Replaying an acknowledged batch must not revert a later manually edited state.
 perform public.apply_application_changes('import',jsonb_build_array(jsonb_build_object('key',repeat('b',64),'data',jsonb_build_object('company','Replay test','position','Developer','status','지원완료'))),false,true,'47948208-5bca-4711-bd33-e5f8d34d41b3');
 perform public.apply_application_changes('import',jsonb_build_array(jsonb_build_object('key',repeat('b',64),'data',jsonb_build_object('company','Replay test','position','Developer','status','면접예정'))),false,true);
 perform public.apply_application_changes('import',jsonb_build_array(jsonb_build_object('key',repeat('b',64),'data',jsonb_build_object('company','Replay test','position','Developer','status','지원완료'))),false,true,'47948208-5bca-4711-bd33-e5f8d34d41b3');
 if (select data->>'status' from public.applications where record_key=repeat('b',64))<>'면접예정' then raise exception 'batch replay overwrote newer status'; end if;
end $$;
select set_config('request.jwt.claim.sub','47948208-5bca-4711-bd33-e5f8d34d41b2',true);
do $$
begin
 if (select count(*) from public.applications)<>0 then raise exception 'cross account read'; end if;
 perform public.apply_application_changes('import',jsonb_build_array(jsonb_build_object('key',repeat('a',64),'data',jsonb_build_object('company','Other account','position','Developer','status','지원완료'))));
 begin
  update public.applications set user_id='47948208-5bca-4711-bd33-e5f8d34d41b1';
  raise exception 'owner reassignment accepted';
 exception when insufficient_privilege then null; end;
end $$;
set local role anon;
do $$
begin
 begin
  perform public.apply_application_changes('import','[]'::jsonb);
  raise exception 'anonymous RPC accepted';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
select 'PASS: dedup, history, certificate/manual preservation, revision conflicts, RLS account isolation, anonymous denial' as verification;
rollback;
