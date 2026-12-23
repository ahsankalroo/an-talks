-- AN TALKS database schema, Row Level Security and storage policies.
-- Run once in the Supabase SQL editor (or via `supabase db push`).
-- Never put the service_role key in the app. The app only uses the anon key.

create extension if not exists citext;
create extension if not exists pgcrypto;

-- ───────────────────────── Tables ─────────────────────────

create table public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  username     citext not null unique
               check (username::text ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null check (char_length(display_name) between 1 and 40),
  bio          text not null default '' check (char_length(bio) <= 160),
  avatar_url   text check (avatar_url is null or avatar_url ~ ('^https://iaaondzxuomfvequfjay\\.supabase\\.co/storage/v1/object/public/avatars/' || id::text || '/[0-9a-f-]{36}\\.(jpg|png|webp)
  created_at   timestamptz not null default now()
);

-- Push tokens live apart from profiles so they are never readable by other users.
create table public.device_tokens (
  user_id    uuid not null references auth.users(id) on delete cascade,
  token      text not null check (char_length(token) <= 200),
  updated_at timestamptz not null default now(),
  primary key (user_id, token)
);

create table public.conversations (
  id              uuid primary key default gen_random_uuid(),
  user_a          uuid not null references public.profiles(id) on delete cascade,
  user_b          uuid not null references public.profiles(id) on delete cascade,
  created_at      timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  check (user_a < user_b),
  unique (user_a, user_b)
);

create table public.conversation_participants (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id         uuid not null references public.profiles(id) on delete cascade,
  last_read_at    timestamptz not null default 'epoch',
  -- "Delete conversation" hides history for this user only.
  hidden_before   timestamptz not null default 'epoch',
  primary key (conversation_id, user_id)
);
create index on public.conversation_participants (user_id);

create table public.messages (
  id                  uuid primary key default gen_random_uuid(),
  conversation_id     uuid not null references public.conversations(id) on delete cascade,
  sender_id           uuid not null references public.profiles(id) on delete cascade,
  client_id           uuid not null,                       -- idempotency key from the app
  kind                text not null check (kind in ('text','voice')),
  body                text check (char_length(body) between 1 and 4000),
  voice_path          text,
  voice_duration_ms   integer check (voice_duration_ms between 1 and 600000),
  created_at          timestamptz not null default now(),
  delivered_at        timestamptz,
  read_at             timestamptz,
  edited_at           timestamptz,
  unique (sender_id, client_id),
  check (
    (kind = 'text'  and body is not null and voice_path is null and voice_duration_ms is null) or
    (kind = 'voice' and body is null and voice_path is not null and voice_duration_ms is not null)
  )
);
create index on public.messages (conversation_id, created_at desc);

create table public.blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table public.reports (
  id              uuid primary key default gen_random_uuid(),
  reporter_id     uuid not null references public.profiles(id) on delete cascade,
  reported_id     uuid not null references public.profiles(id) on delete cascade,
  reason          text not null check (reason in ('spam','harassment','inappropriate','impersonation','other')),
  details         text not null default '' check (char_length(details) <= 500),
  created_at      timestamptz not null default now(),
  check (reporter_id <> reported_id)
);

-- ───────────────────────── Helper functions ─────────────────────────
-- SECURITY DEFINER so policies can check membership without recursive RLS.

create or replace function public.is_participant(conv uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.conversation_participants
    where conversation_id = conv and user_id = auth.uid()
  );
$$;

create or replace function public.is_blocked_between(u1 uuid, u2 uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = u1 and blocked_id = u2) or (blocker_id = u2 and blocked_id = u1)
  );
$$;

-- ───────────────────────── Row Level Security ─────────────────────────

alter table public.profiles                  enable row level security;
alter table public.device_tokens             enable row level security;
alter table public.conversations             enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.messages                  enable row level security;
alter table public.blocks                    enable row level security;
alter table public.reports                   enable row level security;

-- profiles: any signed-in user can search/read; only the owner can write.
create policy profiles_read   on public.profiles for select to authenticated using (true);
create policy profiles_insert on public.profiles for insert to authenticated with check (id = auth.uid());
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy tokens_all on public.device_tokens for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- conversations: read only if you are in them. Creation goes through the RPC below.
create policy conversations_read on public.conversations for select to authenticated
  using (user_a = auth.uid() or user_b = auth.uid());

-- participants: see your own and your partner's row (needed for read receipts); update only your own.
create policy participants_read on public.conversation_participants for select to authenticated
  using (public.is_participant(conversation_id));
create policy participants_update on public.conversation_participants for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- messages
create policy messages_read on public.messages for select to authenticated
  using (
    public.is_participant(conversation_id)
    and created_at > coalesce((
      select hidden_before from public.conversation_participants p
      where p.conversation_id = messages.conversation_id and p.user_id = auth.uid()
    ), 'epoch')
    and not exists (select 1 from public.message_user_deletions d where d.message_id = messages.id and d.user_id = auth.uid())
  );

create policy messages_insert on public.messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and public.is_participant(conversation_id)
    and not exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and public.is_blocked_between(c.user_a, c.user_b)
    )
    and (kind <> 'voice' or voice_path like conversation_id::text || '/%')
  );

create policy messages_update_own_text on public.messages for update to authenticated
  using (sender_id = auth.uid() and kind = 'text' and public.is_participant(conversation_id))
  with check (sender_id = auth.uid() and kind = 'text' and public.is_participant(conversation_id));
create policy messages_delete_own on public.messages for delete to authenticated
  using (sender_id = auth.uid() and public.is_participant(conversation_id));

create table public.message_user_deletions (
  user_id uuid not null references auth.users(id) on delete cascade,
  message_id uuid not null references public.messages(id) on delete cascade,
  deleted_at timestamptz not null default now(),
  primary key (user_id, message_id)
);
alter table public.message_user_deletions enable row level security;
create policy message_user_deletions_read on public.message_user_deletions for select to authenticated using (user_id = auth.uid());
create policy message_user_deletions_insert on public.message_user_deletions for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.messages m where m.id = message_id and public.is_participant(m.conversation_id)));

-- Receipts are written only through the RPCs below.

-- blocks
create policy blocks_read   on public.blocks for select to authenticated using (blocker_id = auth.uid());
create policy blocks_insert on public.blocks for insert to authenticated with check (blocker_id = auth.uid());
create policy blocks_delete on public.blocks for delete to authenticated using (blocker_id = auth.uid());

-- reports: write-only for users (moderators read via dashboard / service role).
create policy reports_insert on public.reports for insert to authenticated with check (reporter_id = auth.uid());

-- ───────────────────────── RPCs ─────────────────────────

create or replace function public.get_or_create_conversation(other uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  a uuid;
  b uuid;
  conv uuid;
begin
  if me is null then raise exception 'not authenticated'; end if;
  if other is null or other = me then raise exception 'invalid user'; end if;
  if not exists (select 1 from public.profiles where id = other) then raise exception 'user not found'; end if;
  if public.is_blocked_between(me, other) then raise exception 'blocked'; end if;
  a := least(me, other); b := greatest(me, other);
  select id into conv from public.conversations where user_a = a and user_b = b;
  if conv is null then raise exception 'message request required'; end if;
  return conv;
end $$;

-- Keep last_message_at fresh and bring a deleted conversation back when a new message arrives.
create or replace function public.on_message_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  return new;
end $$;
create trigger trg_message_insert after insert on public.messages
for each row execute function public.on_message_insert();

create or replace function public.mark_delivered(conv uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_participant(conv) then raise exception 'forbidden'; end if;
  update public.messages set delivered_at = now()
  where conversation_id = conv and sender_id <> auth.uid() and delivered_at is null;
end $$;

create or replace function public.mark_read(conv uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_participant(conv) then raise exception 'forbidden'; end if;
  update public.messages set read_at = now(), delivered_at = coalesce(delivered_at, now())
  where conversation_id = conv and sender_id <> auth.uid() and read_at is null;
  update public.conversation_participants set last_read_at = now()
  where conversation_id = conv and user_id = auth.uid();
end $$;

create or replace function public.delete_conversation(conv uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_participant(conv) then raise exception 'forbidden'; end if;
  update public.conversation_participants
  set hidden_before = now(), last_read_at = now()
  where conversation_id = conv and user_id = auth.uid();
end $$;

-- Conversation list: one row per visible conversation with partner, last message and unread count.
create or replace function public.list_conversations()
returns table (
  conversation_id uuid,
  partner_id uuid,
  partner_username text,
  partner_display_name text,
  partner_avatar_url text,
  last_kind text,
  last_body text,
  last_voice_duration_ms integer,
  last_sender_id uuid,
  last_created_at timestamptz,
  unread_count bigint,
  i_blocked_partner boolean
) language sql stable security definer set search_path = public as $$
  select
    c.id,
    pr.id, pr.username::text, pr.display_name, pr.avatar_url,
    lm.kind, lm.body, lm.voice_duration_ms, lm.sender_id, lm.created_at,
    (select count(*) from public.messages m
       where m.conversation_id = c.id and m.sender_id <> auth.uid()
         and m.read_at is null and m.created_at > me.hidden_before),
    exists (select 1 from public.blocks b where b.blocker_id = auth.uid() and b.blocked_id = pr.id)
  from public.conversations c
  join public.conversation_participants me on me.conversation_id = c.id and me.user_id = auth.uid()
  join public.profiles pr on pr.id = case when c.user_a = auth.uid() then c.user_b else c.user_a end
  join lateral (
    select m.kind, m.body, m.voice_duration_ms, m.sender_id, m.created_at
    from public.messages m
    where m.conversation_id = c.id and m.created_at > me.hidden_before
    order by m.created_at desc limit 1
  ) lm on true
  order by lm.created_at desc;
$$;

revoke all on function public.get_or_create_conversation(uuid), public.mark_delivered(uuid),
  public.mark_read(uuid), public.delete_conversation(uuid), public.list_conversations() from public, anon;
grant execute on function public.get_or_create_conversation(uuid), public.mark_delivered(uuid),
  public.mark_read(uuid), public.delete_conversation(uuid), public.list_conversations() to authenticated;

-- ───────────────────────── Storage (private voice bucket) ─────────────────────────
-- Objects are stored as  <conversation_id>/<uuid>.m4a  and are only reachable by participants.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('voice-messages', 'voice-messages', false, 10485760,
        array['audio/mp4','audio/m4a','audio/x-m4a','audio/aac','audio/mpeg','audio/3gpp'])
on conflict (id) do update set public = false;

create policy voice_upload on storage.objects for insert to authenticated
  with check (
    bucket_id = 'voice-messages'
    and public.is_participant(((storage.foldername(name))[1])::uuid)
  );

create policy voice_read on storage.objects for select to authenticated
  using (
    bucket_id = 'voice-messages'
    and public.is_participant(((storage.foldername(name))[1])::uuid)
  );

-- ───────────────────────── Realtime ─────────────────────────
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.blocks;


-- Message requests: strangers must be accepted before a conversation is opened.
create table if not exists public.message_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','deleted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (sender_id <> recipient_id),
  unique (sender_id, recipient_id)
);
alter table public.message_requests enable row level security;
create policy message_requests_read on public.message_requests for select to authenticated
using (sender_id = (select auth.uid()) or recipient_id = (select auth.uid()));

create or replace function public.send_message_request(other uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); req uuid; existing_status text;
begin
  if me is null then raise exception 'not authenticated'; end if;
  if other is null or other = me then raise exception 'invalid user'; end if;
  if not exists (select 1 from public.profiles where id = other) then raise exception 'user not found'; end if;
  if public.is_blocked_between(me, other) then raise exception 'blocked'; end if;
  select id, status into req, existing_status from public.message_requests where sender_id=me and recipient_id=other;
  if req is not null then
    if existing_status in ('pending','accepted') then return req; end if;
    update public.message_requests set status='pending', created_at=now(), updated_at=now() where id=req;
    return req;
  end if;
  insert into public.message_requests(sender_id,recipient_id) values(me,other)
    on conflict(sender_id,recipient_id) do update set status='pending',created_at=now(),updated_at=now()
    returning id into req;
  return req;
end $$;

create or replace function public.respond_message_request(request_id uuid, accept boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); req public.message_requests%rowtype; a uuid; b uuid; conv uuid;
begin
  if me is null then raise exception 'not authenticated'; end if;
  select * into req from public.message_requests where id=request_id for update;
  if not found or req.recipient_id<>me or req.status<>'pending' then raise exception 'request unavailable'; end if;
  if not accept then
    update public.message_requests set status='deleted',updated_at=now() where id=request_id;
    return null;
  end if;
  if public.is_blocked_between(req.sender_id,req.recipient_id) then raise exception 'blocked'; end if;
  a:=least(req.sender_id,req.recipient_id); b:=greatest(req.sender_id,req.recipient_id);
  insert into public.conversations(user_a,user_b) values(a,b) on conflict(user_a,user_b) do nothing;
  select id into conv from public.conversations where user_a=a and user_b=b;
  insert into public.conversation_participants(conversation_id,user_id) values(conv,a),(conv,b) on conflict do nothing;
  update public.message_requests set status='accepted',updated_at=now() where id=request_id;
  return conv;
end $$;

revoke all on function public.send_message_request(uuid) from public,anon;
grant execute on function public.send_message_request(uuid) to authenticated;
revoke all on function public.respond_message_request(uuid,boolean) from public,anon;
grant execute on function public.respond_message_request(uuid,boolean) to authenticated;
)),
  created_at   timestamptz not null default now()
);

-- Push tokens live apart from profiles so they are never readable by other users.
create table public.device_tokens (
  user_id    uuid not null references auth.users(id) on delete cascade,
  token      text not null check (char_length(token) <= 200),
  updated_at timestamptz not null default now(),
  primary key (user_id, token)
);

create table public.conversations (
  id              uuid primary key default gen_random_uuid(),
  user_a          uuid not null references public.profiles(id) on delete cascade,
  user_b          uuid not null references public.profiles(id) on delete cascade,
  created_at      timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  check (user_a < user_b),
  unique (user_a, user_b)
);

create table public.conversation_participants (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id         uuid not null references public.profiles(id) on delete cascade,
  last_read_at    timestamptz not null default 'epoch',
  -- "Delete conversation" hides history for this user only.
  hidden_before   timestamptz not null default 'epoch',
  primary key (conversation_id, user_id)
);
create index on public.conversation_participants (user_id);

create table public.messages (
  id                  uuid primary key default gen_random_uuid(),
  conversation_id     uuid not null references public.conversations(id) on delete cascade,
  sender_id           uuid not null references public.profiles(id) on delete cascade,
  client_id           uuid not null,                       -- idempotency key from the app
  kind                text not null check (kind in ('text','voice')),
  body                text check (char_length(body) between 1 and 4000),
  voice_path          text,
  voice_duration_ms   integer check (voice_duration_ms between 1 and 600000),
  created_at          timestamptz not null default now(),
  delivered_at        timestamptz,
  read_at             timestamptz,
  unique (sender_id, client_id),
  check (
    (kind = 'text'  and body is not null and voice_path is null and voice_duration_ms is null) or
    (kind = 'voice' and body is null and voice_path is not null and voice_duration_ms is not null)
  )
);
create index on public.messages (conversation_id, created_at desc);

create table public.blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table public.reports (
  id              uuid primary key default gen_random_uuid(),
  reporter_id     uuid not null references public.profiles(id) on delete cascade,
  reported_id     uuid not null references public.profiles(id) on delete cascade,
  reason          text not null check (reason in ('spam','harassment','inappropriate','impersonation','other')),
  details         text not null default '' check (char_length(details) <= 500),
  created_at      timestamptz not null default now(),
  check (reporter_id <> reported_id)
);

-- ───────────────────────── Helper functions ─────────────────────────
-- SECURITY DEFINER so policies can check membership without recursive RLS.

create or replace function public.is_participant(conv uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.conversation_participants
    where conversation_id = conv and user_id = auth.uid()
  );
$$;

create or replace function public.is_blocked_between(u1 uuid, u2 uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = u1 and blocked_id = u2) or (blocker_id = u2 and blocked_id = u1)
  );
$$;

-- ───────────────────────── Row Level Security ─────────────────────────

alter table public.profiles                  enable row level security;
alter table public.device_tokens             enable row level security;
alter table public.conversations             enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.messages                  enable row level security;
alter table public.blocks                    enable row level security;
alter table public.reports                   enable row level security;

-- profiles: any signed-in user can search/read; only the owner can write.
create policy profiles_read   on public.profiles for select to authenticated using (true);
create policy profiles_insert on public.profiles for insert to authenticated with check (id = auth.uid());
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy tokens_all on public.device_tokens for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- conversations: read only if you are in them. Creation goes through the RPC below.
create policy conversations_read on public.conversations for select to authenticated
  using (user_a = auth.uid() or user_b = auth.uid());

-- participants: see your own and your partner's row (needed for read receipts); update only your own.
create policy participants_read on public.conversation_participants for select to authenticated
  using (public.is_participant(conversation_id));
create policy participants_update on public.conversation_participants for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- messages
create policy messages_read on public.messages for select to authenticated
  using (
    public.is_participant(conversation_id)
    and created_at > coalesce((
      select hidden_before from public.conversation_participants p
      where p.conversation_id = messages.conversation_id and p.user_id = auth.uid()
    ), 'epoch')
  );

create policy messages_insert on public.messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and public.is_participant(conversation_id)
    and not exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and public.is_blocked_between(c.user_a, c.user_b)
    )
    and (kind <> 'voice' or voice_path like conversation_id::text || '/%')
  );

-- Receipts are written only through the RPCs below; no direct UPDATE/DELETE on messages.

-- blocks
create policy blocks_read   on public.blocks for select to authenticated using (blocker_id = auth.uid());
create policy blocks_insert on public.blocks for insert to authenticated with check (blocker_id = auth.uid());
create policy blocks_delete on public.blocks for delete to authenticated using (blocker_id = auth.uid());

-- reports: write-only for users (moderators read via dashboard / service role).
create policy reports_insert on public.reports for insert to authenticated with check (reporter_id = auth.uid());

-- ───────────────────────── RPCs ─────────────────────────

create or replace function public.get_or_create_conversation(other uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  a uuid;
  b uuid;
  conv uuid;
begin
  if me is null then raise exception 'not authenticated'; end if;
  if other is null or other = me then raise exception 'invalid user'; end if;
  if not exists (select 1 from public.profiles where id = other) then raise exception 'user not found'; end if;
  if public.is_blocked_between(me, other) then raise exception 'blocked'; end if;
  a := least(me, other); b := greatest(me, other);
  select id into conv from public.conversations where user_a = a and user_b = b;
  if conv is null then raise exception 'message request required'; end if;
  return conv;
end $$;

-- Keep last_message_at fresh and bring a deleted conversation back when a new message arrives.
create or replace function public.on_message_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  return new;
end $$;
create trigger trg_message_insert after insert on public.messages
for each row execute function public.on_message_insert();

create or replace function public.mark_delivered(conv uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_participant(conv) then raise exception 'forbidden'; end if;
  update public.messages set delivered_at = now()
  where conversation_id = conv and sender_id <> auth.uid() and delivered_at is null;
end $$;

create or replace function public.mark_read(conv uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_participant(conv) then raise exception 'forbidden'; end if;
  update public.messages set read_at = now(), delivered_at = coalesce(delivered_at, now())
  where conversation_id = conv and sender_id <> auth.uid() and read_at is null;
  update public.conversation_participants set last_read_at = now()
  where conversation_id = conv and user_id = auth.uid();
end $$;

create or replace function public.delete_conversation(conv uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_participant(conv) then raise exception 'forbidden'; end if;
  update public.conversation_participants
  set hidden_before = now(), last_read_at = now()
  where conversation_id = conv and user_id = auth.uid();
end $$;

-- Conversation list: one row per visible conversation with partner, last message and unread count.
create or replace function public.list_conversations()
returns table (
  conversation_id uuid,
  partner_id uuid,
  partner_username text,
  partner_display_name text,
  partner_avatar_url text,
  last_kind text,
  last_body text,
  last_voice_duration_ms integer,
  last_sender_id uuid,
  last_created_at timestamptz,
  unread_count bigint,
  i_blocked_partner boolean
) language sql stable security definer set search_path = public as $$
  select
    c.id,
    pr.id, pr.username::text, pr.display_name, pr.avatar_url,
    lm.kind, lm.body, lm.voice_duration_ms, lm.sender_id, lm.created_at,
    (select count(*) from public.messages m
       where m.conversation_id = c.id and m.sender_id <> auth.uid()
         and m.read_at is null and m.created_at > me.hidden_before),
    exists (select 1 from public.blocks b where b.blocker_id = auth.uid() and b.blocked_id = pr.id)
  from public.conversations c
  join public.conversation_participants me on me.conversation_id = c.id and me.user_id = auth.uid()
  join public.profiles pr on pr.id = case when c.user_a = auth.uid() then c.user_b else c.user_a end
  join lateral (
    select m.kind, m.body, m.voice_duration_ms, m.sender_id, m.created_at
    from public.messages m
    where m.conversation_id = c.id and m.created_at > me.hidden_before
    order by m.created_at desc limit 1
  ) lm on true
  order by lm.created_at desc;
$$;

revoke all on function public.get_or_create_conversation(uuid), public.mark_delivered(uuid),
  public.mark_read(uuid), public.delete_conversation(uuid), public.list_conversations() from public, anon;
grant execute on function public.get_or_create_conversation(uuid), public.mark_delivered(uuid),
  public.mark_read(uuid), public.delete_conversation(uuid), public.list_conversations() to authenticated;

-- ───────────────────────── Storage (private voice bucket) ─────────────────────────
-- Objects are stored as  <conversation_id>/<uuid>.m4a  and are only reachable by participants.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('voice-messages', 'voice-messages', false, 10485760,
        array['audio/mp4','audio/m4a','audio/x-m4a','audio/aac','audio/mpeg','audio/3gpp'])
on conflict (id) do update set public = false;

create policy voice_upload on storage.objects for insert to authenticated
  with check (
    bucket_id = 'voice-messages'
    and public.is_participant(((storage.foldername(name))[1])::uuid)
  );

create policy voice_read on storage.objects for select to authenticated
  using (
    bucket_id = 'voice-messages'
    and public.is_participant(((storage.foldername(name))[1])::uuid)
  );

-- ───────────────────────── Realtime ─────────────────────────
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.blocks;


-- Message requests: strangers must be accepted before a conversation is opened.
create table if not exists public.message_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','deleted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (sender_id <> recipient_id),
  unique (sender_id, recipient_id)
);
alter table public.message_requests enable row level security;
create policy message_requests_read on public.message_requests for select to authenticated
using (sender_id = (select auth.uid()) or recipient_id = (select auth.uid()));

create or replace function public.send_message_request(other uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); req uuid; existing_status text;
begin
  if me is null then raise exception 'not authenticated'; end if;
  if other is null or other = me then raise exception 'invalid user'; end if;
  if not exists (select 1 from public.profiles where id = other) then raise exception 'user not found'; end if;
  if public.is_blocked_between(me, other) then raise exception 'blocked'; end if;
  select id, status into req, existing_status from public.message_requests where sender_id=me and recipient_id=other;
  if req is not null then
    if existing_status in ('pending','accepted') then return req; end if;
    update public.message_requests set status='pending', created_at=now(), updated_at=now() where id=req;
    return req;
  end if;
  insert into public.message_requests(sender_id,recipient_id) values(me,other)
    on conflict(sender_id,recipient_id) do update set status='pending',created_at=now(),updated_at=now()
    returning id into req;
  return req;
end $$;

create or replace function public.respond_message_request(request_id uuid, accept boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); req public.message_requests%rowtype; a uuid; b uuid; conv uuid;
begin
  if me is null then raise exception 'not authenticated'; end if;
  select * into req from public.message_requests where id=request_id for update;
  if not found or req.recipient_id<>me or req.status<>'pending' then raise exception 'request unavailable'; end if;
  if not accept then
    update public.message_requests set status='deleted',updated_at=now() where id=request_id;
    return null;
  end if;
  if public.is_blocked_between(req.sender_id,req.recipient_id) then raise exception 'blocked'; end if;
  a:=least(req.sender_id,req.recipient_id); b:=greatest(req.sender_id,req.recipient_id);
  insert into public.conversations(user_a,user_b) values(a,b) on conflict(user_a,user_b) do nothing;
  select id into conv from public.conversations where user_a=a and user_b=b;
  insert into public.conversation_participants(conversation_id,user_id) values(conv,a),(conv,b) on conflict do nothing;
  update public.message_requests set status='accepted',updated_at=now() where id=request_id;
  return conv;
end $$;

revoke all on function public.send_message_request(uuid) from public,anon;
grant execute on function public.send_message_request(uuid) to authenticated;
revoke all on function public.respond_message_request(uuid,boolean) from public,anon;
grant execute on function public.respond_message_request(uuid,boolean) to authenticated;
