-- Existing demo identities and session hashes are preserved. Only the server
-- service role can access these tables or RPCs; browser/Expo keys cannot.
create table public.eight_profiles (user_id text primary key, data jsonb not null);
create table public.eight_meetings (
  id text primary key,
  data jsonb not null,
  revision integer not null default 0 check (revision >= 0),
  sort_order bigint generated always as identity unique
);
create table public.eight_coupons (user_id text not null, coupon_id text not null, primary key (user_id,coupon_id));
create table public.eight_metadata (key text primary key, value text not null);
create table public.eight_guest_sessions (token_hash text primary key check (token_hash ~ '^[a-f0-9]{64}$'), user_id text not null, expires_at bigint not null);
create index eight_guest_sessions_expiry on public.eight_guest_sessions (expires_at);

alter table public.eight_profiles enable row level security;
alter table public.eight_meetings enable row level security;
alter table public.eight_coupons enable row level security;
alter table public.eight_metadata enable row level security;
alter table public.eight_guest_sessions enable row level security;
revoke all on table public.eight_profiles,public.eight_meetings,public.eight_coupons,public.eight_metadata,public.eight_guest_sessions from public,anon,authenticated;
revoke all on sequence public.eight_meetings_sort_order_seq from public,anon,authenticated;
grant select,insert,update,delete on table public.eight_profiles,public.eight_meetings,public.eight_coupons,public.eight_metadata,public.eight_guest_sessions to service_role;
grant usage,select,update on sequence public.eight_meetings_sort_order_seq to service_role;

create function public.eight_bootstrap(p_created_at text,p_meetings jsonb) returns text
language plpgsql security invoker set search_path = '' as $$
declare result text;
begin
  perform pg_catalog.pg_advisory_xact_lock(84731901);
  select value into result from public.eight_metadata where key='createdAt';
  if result is not null then return result; end if;
  insert into public.eight_meetings(id,data)
    select item->>'id',item from pg_catalog.jsonb_array_elements(p_meetings) as item on conflict(id) do nothing;
  insert into public.eight_metadata(key,value) values ('createdAt',p_created_at);
  return p_created_at;
end $$;

create function public.eight_compare_and_swap(p_id text,p_revision integer,p_data jsonb) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare changed integer;
begin
  update public.eight_meetings set data=p_data,revision=revision+1 where id=p_id and revision=p_revision;
  get diagnostics changed = row_count;
  return changed=1;
end $$;

create function public.eight_import_legacy(p_meetings jsonb,p_coupons jsonb,p_user_id text) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.eight_meetings(id,data)
    select item->>'id',item from pg_catalog.jsonb_array_elements(p_meetings) as item on conflict(id) do nothing;
  insert into public.eight_coupons(user_id,coupon_id)
    select p_user_id,item from pg_catalog.jsonb_array_elements_text(p_coupons) as item on conflict do nothing;
end $$;

create function public.eight_import_d1(p_snapshot jsonb,p_sha256 text) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare previous text; result jsonb; highest bigint;
begin
  perform pg_catalog.pg_advisory_xact_lock(84731901);
  if p_sha256 !~ '^[a-f0-9]{64}$' or p_snapshot->>'version' <> '1' then raise exception 'Invalid snapshot'; end if;
  select value into previous from public.eight_metadata where key='d1_import_sha256';
  if previous is not null and previous<>p_sha256 then raise exception 'Another snapshot was already imported'; end if;
  if previous is null then
    if exists(select 1 from public.eight_profiles) or exists(select 1 from public.eight_meetings)
      or exists(select 1 from public.eight_coupons) or exists(select 1 from public.eight_guest_sessions)
      or exists(select 1 from public.eight_metadata) then raise exception 'Destination must be empty'; end if;
    insert into public.eight_profiles(user_id,data) select user_id,data from pg_catalog.jsonb_to_recordset(p_snapshot->'profiles') as x(user_id text,data jsonb);
    insert into public.eight_meetings(id,data,revision,sort_order) overriding system value
      select id,data,revision,sort_order from pg_catalog.jsonb_to_recordset(p_snapshot->'meetings') as x(id text,data jsonb,revision integer,sort_order bigint) order by sort_order;
    select max(sort_order) into highest from public.eight_meetings;
    perform pg_catalog.setval('public.eight_meetings_sort_order_seq'::pg_catalog.regclass,coalesce(highest,1),highest is not null);
    insert into public.eight_coupons(user_id,coupon_id) select user_id,coupon_id from pg_catalog.jsonb_to_recordset(p_snapshot->'coupons') as x(user_id text,coupon_id text);
    insert into public.eight_guest_sessions(token_hash,user_id,expires_at) select token_hash,user_id,expires_at from pg_catalog.jsonb_to_recordset(p_snapshot->'guest_sessions') as x(token_hash text,user_id text,expires_at bigint);
    insert into public.eight_metadata(key,value) select key,value from pg_catalog.jsonb_to_recordset(p_snapshot->'metadata') as x(key text,value text);
    if not exists(select 1 from public.eight_metadata where key='createdAt') then raise exception 'Missing original coupon date'; end if;
    insert into public.eight_metadata(key,value) values ('d1_import_sha256',p_sha256),('d1_imported_at',pg_catalog.now()::text);
  end if;
  select pg_catalog.jsonb_build_object(
    'profiles',(select count(*) from public.eight_profiles),
    'meetings',(select count(*) from public.eight_meetings),
    'coupons',(select count(*) from public.eight_coupons),
    'guest_sessions',(select count(*) from public.eight_guest_sessions),
    'sha256',p_sha256
  ) into result;
  return result;
end $$;

revoke execute on function public.eight_bootstrap(text,jsonb),public.eight_compare_and_swap(text,integer,jsonb),public.eight_import_legacy(jsonb,jsonb,text),public.eight_import_d1(jsonb,text) from public,anon,authenticated;
grant execute on function public.eight_bootstrap(text,jsonb),public.eight_compare_and_swap(text,integer,jsonb),public.eight_import_legacy(jsonb,jsonb,text),public.eight_import_d1(jsonb,text) to service_role;
