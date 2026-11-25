create function public.eight_change_credits(
  p_key text,
  p_expected text,
  p_next text,
  p_meeting_id text,
  p_meeting_revision integer,
  p_meeting jsonb
) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  if p_key not like 'demoCredits:%' then
    return false;
  end if;

  -- Lock the exact meeting revision before touching the wallet.
  if p_meeting_id is not null then
    perform 1 from public.eight_meetings
      where id = p_meeting_id and revision = p_meeting_revision
      for update;
    if not found then return false; end if;
  end if;

  if p_expected is null then
    insert into public.eight_metadata (key, value) values (p_key, p_next)
      on conflict (key) do nothing;
  else
    update public.eight_metadata set value = p_next
      where key = p_key and value = p_expected;
  end if;
  if not found then return false; end if;

  if p_meeting_id is not null then
    update public.eight_meetings set data = p_meeting, revision = revision + 1
      where id = p_meeting_id;
  end if;
  return true;
end;
$$;

revoke execute on function public.eight_change_credits(text,text,text,text,integer,jsonb) from public,anon,authenticated;
grant execute on function public.eight_change_credits(text,text,text,text,integer,jsonb) to service_role;
