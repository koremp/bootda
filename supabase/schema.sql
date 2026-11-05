-- Schema snapshot applied to the remote boot-da project.
create table public.applications (
 user_id uuid not null references auth.users(id) on delete cascade,
 record_key text not null check (record_key ~ '^[a-f0-9]{64}$'),
 data jsonb not null check (jsonb_typeof(data) = 'object' and length(data->>'company') > 0 and length(data->>'position') > 0),
 revision bigint not null default 1,
 updated_at timestamptz not null default now(),
 primary key (user_id, record_key)
);
alter table public.applications enable row level security;
revoke all on public.applications from anon;
grant select, insert, update, delete on public.applications to authenticated;
create policy applications_select on public.applications for select to authenticated using ((select auth.uid()) = user_id);
create policy applications_insert on public.applications for insert to authenticated with check ((select auth.uid()) = user_id);
create policy applications_update on public.applications for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy applications_delete on public.applications for delete to authenticated using ((select auth.uid()) = user_id);

create table public.application_sync_batches (
 user_id uuid not null references auth.users(id) on delete cascade,
 batch_id uuid not null,
 result jsonb not null,
 created_at timestamptz not null default now(),
 primary key(user_id,batch_id)
);
alter table public.application_sync_batches enable row level security;
revoke all on public.application_sync_batches from anon;
grant select, insert on public.application_sync_batches to authenticated;
create policy sync_batches_select on public.application_sync_batches for select to authenticated using ((select auth.uid())=user_id);
create policy sync_batches_insert on public.application_sync_batches for insert to authenticated with check ((select auth.uid())=user_id);

CREATE OR REPLACE FUNCTION public.apply_application_changes(p_mode text, p_rows jsonb, p_preserve_status boolean DEFAULT false, p_extension boolean DEFAULT false, p_batch_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 uid uuid := auth.uid(); item jsonb; current_row public.applications%rowtype;
 saved_result jsonb; next_data jsonb; next_key text; previous_key text; seen text[] := '{}';
 inserted integer := 0; changed integer := 0; removed integer := 0; conflicts integer := 0;
begin
 if uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
 if p_mode not in ('import','mutate') or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 5000 then raise exception 'Invalid batch' using errcode = '22023'; end if;
 -- Serialize imports and edits for this account, including inserts of the same key.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text,0));
 if p_batch_id is not null then
  select result into saved_result from public.application_sync_batches where user_id=uid and batch_id=p_batch_id;
  if found then return saved_result; end if;
 end if;
 for item in select value from jsonb_array_elements(p_rows) loop
  next_key := item->>'key'; previous_key := coalesce(item->>'previousKey',next_key);
  if p_mode = 'import' and next_key = any(seen) then continue; end if;
  seen := array_append(seen,next_key);
  select * into current_row from public.applications where user_id=uid and record_key=previous_key for update;
  if p_mode = 'mutate' and item->>'op' = 'delete' then
   if not found or current_row.revision <> (item->>'revision')::bigint then raise exception 'Record changed; reload' using errcode='40001'; end if;
   delete from public.applications where user_id=uid and record_key=previous_key;
   removed:=removed+1; continue;
  end if;
  next_data := item->'data';
  if p_mode='import' then
   if current_row.user_id is null then
    insert into public.applications(user_id,record_key,data) values(uid,next_key,next_data || jsonb_build_object('statusOrigin',case when p_extension then 'extension' else 'import' end));
    inserted:=inserted+1;
   else
    next_data:=current_row.data;
    if coalesce(current_row.data->>'logoUrl','')='' and coalesce(item->'data'->>'logoUrl','')<>'' then
     next_data:=next_data || jsonb_build_object('logoUrl',item->'data'->>'logoUrl');
    end if;
    if coalesce(current_row.data->>'url','')='' and coalesce(item->'data'->>'url','')<>'' then
     next_data:=next_data || jsonb_build_object('url',item->'data'->>'url');
    end if;
    if current_row.data->>'status' is distinct from item->'data'->>'status' and not p_preserve_status then
     if p_extension and current_row.data->>'statusOrigin'='manual' then
      conflicts:=conflicts+1;
     else
      next_data:=next_data || jsonb_build_object('status',item->'data'->>'status','history',coalesce(current_row.data->'history','[]'::jsonb) || jsonb_build_array(jsonb_build_object('from',current_row.data->>'status','to',item->'data'->>'status','at',now())),'statusOrigin',case when p_extension then 'extension' else 'import' end);
     end if;
    end if;
    if next_data is distinct from current_row.data then
     update public.applications set data=next_data,revision=revision+1,updated_at=now() where user_id=uid and record_key=next_key;
     changed:=changed+1;
    end if;
   end if;
  else
   if item->>'op' <> 'put' then raise exception 'Invalid operation' using errcode='22023'; end if;
   if current_row.user_id is null then
    if coalesce((item->>'revision')::bigint,0)<>0 then raise exception 'Record changed; reload' using errcode='40001'; end if;
    insert into public.applications(user_id,record_key,data) values(uid,next_key,next_data || jsonb_build_object('statusOrigin','manual'));
    inserted:=inserted+1;
   else
    if current_row.revision <> (item->>'revision')::bigint then raise exception 'Record changed; reload' using errcode='40001'; end if;
    next_data:=next_data || jsonb_build_object('history',coalesce(current_row.data->'history','[]'::jsonb),'statusOrigin',current_row.data->>'statusOrigin');
    if current_row.data->>'status' is distinct from next_data->>'status' then
     next_data:=next_data || jsonb_build_object('statusOrigin','manual','history',(next_data->'history') || jsonb_build_array(jsonb_build_object('from',current_row.data->>'status','to',next_data->>'status','at',now())));
    end if;
    update public.applications set record_key=next_key,data=next_data,revision=revision+1,updated_at=now() where user_id=uid and record_key=previous_key;
    changed:=changed+1;
   end if;
  end if;
 end loop;
 saved_result:=jsonb_build_object('inserted',inserted,'changed',changed,'removed',removed,'conflicts',conflicts);
 if p_batch_id is not null then insert into public.application_sync_batches(user_id,batch_id,result) values(uid,p_batch_id,saved_result); end if;
 return saved_result;
end;
$function$;

revoke all on function public.apply_application_changes(text,jsonb,boolean,boolean,uuid) from public,anon;
grant execute on function public.apply_application_changes(text,jsonb,boolean,boolean,uuid) to authenticated;
