-- Run in an empty dedicated test project after the migration, before importing
-- real records. Each test block rolls back its own inserts using a savepoint.
do $$
declare result text; changed boolean; stats jsonb; snapshot jsonb;
begin
  if exists(select 1 from public.eight_metadata) or exists(select 1 from public.eight_profiles) or exists(select 1 from public.eight_meetings) or exists(select 1 from public.eight_coupons) or exists(select 1 from public.eight_guest_sessions) then raise exception 'Tests require an empty project'; end if;
  begin
  if public.eight_bootstrap('2026-11-13T00:00:00.000Z','[{"id":"m-one","hostId":"u1"}]') <> '2026-11-13T00:00:00.000Z' then raise exception 'bootstrap date'; end if;
  if public.eight_bootstrap('2099-01-01','[]') <> '2026-11-13T00:00:00.000Z' then raise exception 'bootstrap idempotence'; end if;
  perform public.eight_import_legacy('[{"id":"m-one","hostId":"attacker"}]','["cafe","cafe"]','u1');
  if (select data->>'hostId' from public.eight_meetings where id='m-one') <> 'u1' then raise exception 'legacy overwrite'; end if;
  if (select count(*) from public.eight_coupons) <> 1 then raise exception 'coupon duplicates'; end if;
  if not public.eight_compare_and_swap('m-one',0,'{"id":"m-one","hostId":"u1","closed":true}') then raise exception 'CAS update'; end if;
  if public.eight_compare_and_swap('m-one',0,'{"id":"m-one","deleted":true}') then raise exception 'stale CAS'; end if;
  if (select revision from public.eight_meetings where id='m-one') <> 1 then raise exception 'CAS revision'; end if;
  if has_table_privilege('anon','public.eight_profiles','select') or has_table_privilege('authenticated','public.eight_guest_sessions','select') then raise exception 'public table grants'; end if;
  if has_function_privilege('anon','public.eight_import_d1(jsonb,text)','execute') or has_function_privilege('authenticated','public.eight_compare_and_swap(text,integer,jsonb)','execute') then raise exception 'public RPC grants'; end if;
  if not has_function_privilege('service_role','public.eight_import_d1(jsonb,text)','execute') then raise exception 'server RPC grant'; end if;
  if exists(select 1 from pg_class where oid in ('public.eight_profiles'::regclass,'public.eight_meetings'::regclass,'public.eight_coupons'::regclass,'public.eight_metadata'::regclass,'public.eight_guest_sessions'::regclass) and not relrowsecurity) then raise exception 'RLS disabled'; end if;

    raise exception using errcode='P7777',message='rollback test data';
  exception when sqlstate 'P7777' then null;
  end;
  begin
  snapshot=jsonb_build_object(
    'version',1,
    'profiles','[{"user_id":"u1","data":{"id":"u1","name":"기존게스트"}}]'::jsonb,
    'meetings','[{"sort_order":99,"id":"m-deleted","revision":7,"data":{"id":"m-deleted","deleted":true}},{"sort_order":102,"id":"m-kept","revision":3,"data":{"id":"m-kept","hostId":"u1"}}]'::jsonb,
    'coupons','[{"user_id":"u1","coupon_id":"cafe"}]'::jsonb,
    'metadata','[{"key":"createdAt","value":"2026-11-13T00:00:00.000Z"}]'::jsonb,
    'guest_sessions',jsonb_build_array(jsonb_build_object('token_hash',repeat('a',64),'user_id','u1','expires_at',1900000000000))
  );
  stats=public.eight_import_d1(snapshot,repeat('b',64));
  if (stats->>'meetings')::int <> 2 or (stats->>'guest_sessions')::int <> 1 then raise exception 'import counts'; end if;
  if public.eight_import_d1(snapshot,repeat('b',64)) <> stats then raise exception 'import retry'; end if;
  if (select revision from public.eight_meetings where id='m-deleted') <> 7 then raise exception 'deleted revision'; end if;
  if (select value from public.eight_metadata where key='createdAt') <> '2026-11-13T00:00:00.000Z' then raise exception 'coupon validity date'; end if;
  if (select expires_at from public.eight_guest_sessions where user_id='u1') <> 1900000000000 then raise exception 'session expiry'; end if;
  insert into public.eight_meetings(id,data) values ('m-next','{}');
  if (select sort_order from public.eight_meetings where id='m-next') <= 102 then raise exception 'identity sequence reset'; end if;
  begin
    perform public.eight_import_d1(snapshot,repeat('c',64));
    raise exception using errcode='P0002',message='different snapshot accepted';
  exception when sqlstate 'P0001' then null;
  end;
    raise exception using errcode='P7777',message='rollback test data';
  exception when sqlstate 'P7777' then null;
  end;
  begin
    perform public.eight_import_d1(jsonb_set(snapshot,'{guest_sessions,0,token_hash}','"invalid"'),repeat('d',64));
    raise exception using errcode='P0002',message='invalid snapshot accepted';
  exception when check_violation then null;
  end;
  if exists(select 1 from public.eight_profiles) or exists(select 1 from public.eight_metadata) then raise exception 'partial migration committed'; end if;
  raise notice 'PASS: bootstrap, legacy ownership, coupons, CAS, grants, RLS, D1 import, retries, session hashes, ordering, rollback';
end $$;
select 'passed' as storage_sql_tests;
