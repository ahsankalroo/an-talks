-- RLS / security tests. Run after 00_mock_supabase.sql and schema.sql (see run_db_tests.sh).
-- Each check prints PASS or aborts with an exception (FAIL).
\set ON_ERROR_STOP on

-- Supabase grants table privileges to API roles by default; RLS is what restricts them.
grant usage on schema public to anon, authenticated;
grant all on all tables in schema public to anon, authenticated;

-- ── helpers (test DB only) ──
create function t_login(u uuid) returns void language plpgsql as
$$ begin perform set_config('request.jwt.claim.sub', u::text, false); execute 'set role authenticated'; end $$;
create function t_anon() returns void language plpgsql as
$$ begin perform set_config('request.jwt.claim.sub', '', false); execute 'set role anon'; end $$;
create function t_logout() returns void language plpgsql as
$$ begin execute 'reset role'; perform set_config('request.jwt.claim.sub', '', false); end $$;
create function t_ok(cond boolean, msg text) returns void language plpgsql as
$$ begin if cond is not true then raise exception 'FAIL: %', msg; end if; raise notice 'PASS: %', msg; end $$;
-- Statement must fail with the given SQLSTATE.
create function t_denied(stmt text, expected text, msg text) returns void language plpgsql as
$$ begin
  begin execute stmt;
  exception when others then
    if sqlstate = expected then raise notice 'PASS: %', msg; return; end if;
    raise exception 'FAIL: % (expected %, got % %)', msg, expected, sqlstate, sqlerrm;
  end;
  raise exception 'FAIL: % (statement succeeded but should have failed)', msg;
end $$;
-- Statement must succeed but touch exactly n rows (used for RLS-filtered UPDATE/DELETE).
create function t_rows(stmt text, n int, msg text) returns void language plpgsql as
$$ declare got int; begin
  execute stmt; get diagnostics got = row_count;
  if got <> n then raise exception 'FAIL: % (expected % rows, got %)', msg, n, got; end if;
  raise notice 'PASS: %', msg;
end $$;
create function t_count(q text) returns bigint language plpgsql as
$$ declare n bigint; begin execute 'select count(*) from (' || q || ') x' into n; return n; end $$;

-- ── fixtures (as superuser) ──
insert into auth.users values
  ('aaaaaaaa-0000-0000-0000-000000000001'), ('bbbbbbbb-0000-0000-0000-000000000002'), ('cccccccc-0000-0000-0000-000000000003');
insert into public.profiles (id, username, display_name) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'alice', 'Alice'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'bob', 'Bob'),
  ('cccccccc-0000-0000-0000-000000000003', 'carol', 'Carol');

-- A=alice, B=bob, C=carol (outsider)
\set A '''aaaaaaaa-0000-0000-0000-000000000001'''
\set B '''bbbbbbbb-0000-0000-0000-000000000002'''
\set C '''cccccccc-0000-0000-0000-000000000003'''

-- ══ Profiles ══
select t_anon();
select t_ok(t_count('select 1 from public.profiles') = 0, 'anonymous users cannot read profiles');
select t_logout();

select t_login(:A);
select t_ok(t_count('select 1 from public.profiles') = 3, 'signed-in users can search profiles');
select t_rows($$update public.profiles set display_name='Hacked' where id='bbbbbbbb-0000-0000-0000-000000000002'$$, 0, 'cannot update another user''s profile');
select t_rows($$update public.profiles set display_name='Alice A' where id='aaaaaaaa-0000-0000-0000-000000000001'$$, 1, 'can update own profile');
select t_denied($$insert into public.profiles (id, username, display_name) values (gen_random_uuid(),'ghost','Ghost')$$, '42501', 'cannot insert a profile for someone else');
select t_denied($$update public.profiles set username='AB' where id='aaaaaaaa-0000-0000-0000-000000000001'$$, '23514', 'username format enforced (too short / uppercase rejected by citext regex on ::text)');
select t_denied($$update public.profiles set username='bad name' where id='aaaaaaaa-0000-0000-0000-000000000001'$$, '23514', 'username with spaces rejected');
select t_denied($$update public.profiles set username='BOB' where id='aaaaaaaa-0000-0000-0000-000000000001'$$, '23514', 'uppercase username rejected');
select t_denied($$update public.profiles set username='bob' where id='aaaaaaaa-0000-0000-0000-000000000001'$$, '23505', 'usernames are unique');
select t_denied($$update public.profiles set bio=repeat('x',161) where id='aaaaaaaa-0000-0000-0000-000000000001'$$, '23514', 'bio length limit enforced');
select t_logout();

-- ══ Conversations ══
select t_login(:A);
select t_denied($$insert into public.conversations (user_a,user_b) values ('aaaaaaaa-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000002')$$, '42501', 'clients cannot insert conversations directly');
create temp table conv as select public.get_or_create_conversation(:B) as id;
grant all on conv to authenticated;
select t_ok((select count(*) from conv) = 1, 'alice can start a conversation with bob');
select t_ok(public.get_or_create_conversation(:B) = (select id from conv), 'creating the same conversation twice returns the same id (no duplicates)');
select t_denied($$select public.get_or_create_conversation('aaaaaaaa-0000-0000-0000-000000000001')$$, 'P0001', 'cannot start a conversation with yourself');
select t_denied($$select public.get_or_create_conversation(gen_random_uuid())$$, 'P0001', 'cannot start a conversation with a non-existent user');
select t_logout();
select t_login(:B);
select t_ok(public.get_or_create_conversation(:A) = (select id from conv), 'bob resolves to the same conversation');
select t_logout();
select t_login(:C);
select t_ok(t_count('select 1 from public.conversations') = 0, 'outsider cannot see the conversation');
select t_ok(t_count('select 1 from public.conversation_participants') = 0, 'outsider cannot see participants');
select t_logout();

-- ══ Messages ══
select t_login(:A);
insert into public.messages (conversation_id, sender_id, client_id, kind, body)
  select id, :A, gen_random_uuid(), 'text', 'hello bob' from conv;
select t_ok(t_count('select 1 from public.messages') = 1, 'participant can send and read a text message');
select t_denied($$insert into public.messages (conversation_id, sender_id, client_id, kind, body) select id, 'bbbbbbbb-0000-0000-0000-000000000002', gen_random_uuid(), 'text', 'spoofed' from conv$$, '42501', 'cannot send a message as another user');
select t_denied($$insert into public.messages (conversation_id, sender_id, client_id, kind, body) select id, 'aaaaaaaa-0000-0000-0000-000000000001', gen_random_uuid(), 'text', repeat('x',4001) from conv$$, '23514', 'message body longer than 4000 chars rejected');
select t_denied($$insert into public.messages (conversation_id, sender_id, client_id, kind, body) select id, 'aaaaaaaa-0000-0000-0000-000000000001', gen_random_uuid(), 'text', null from conv$$, '23514', 'text message without body rejected');
select t_denied($$insert into public.messages (conversation_id, sender_id, client_id, kind, body, voice_path, voice_duration_ms) select id, 'aaaaaaaa-0000-0000-0000-000000000001', gen_random_uuid(), 'voice', 'x', id::text||'/a.m4a', 1000 from conv$$, '23514', 'voice message with a text body rejected');
select t_denied($$insert into public.messages (conversation_id, sender_id, client_id, kind, voice_path, voice_duration_ms) select id, 'aaaaaaaa-0000-0000-0000-000000000001', gen_random_uuid(), 'voice', 'other-conv/a.m4a', 1000 from conv$$, '42501', 'voice path must live inside the conversation folder');
insert into public.messages (conversation_id, sender_id, client_id, kind, voice_path, voice_duration_ms)
  select id, :A, gen_random_uuid(), 'voice', id::text || '/clip1.m4a', 4200 from conv;
select t_ok(t_count($$select 1 from public.messages where kind='voice'$$) = 1, 'participant can send a voice message record');
select t_denied($$insert into public.messages (conversation_id, sender_id, client_id, kind, voice_path, voice_duration_ms) select id, 'aaaaaaaa-0000-0000-0000-000000000001', gen_random_uuid(), 'voice', id::text||'/z.m4a', 0 from conv$$, '23514', 'zero-length voice duration rejected');
-- idempotency
create temp table dup as select gen_random_uuid() as cid;
grant all on dup to authenticated;
insert into public.messages (conversation_id, sender_id, client_id, kind, body) select conv.id, :A, dup.cid, 'text', 'once' from conv, dup;
select t_denied($$insert into public.messages (conversation_id, sender_id, client_id, kind, body) select conv.id, 'aaaaaaaa-0000-0000-0000-000000000001', dup.cid, 'text', 'once' from conv, dup$$, '23505', 'retrying the same client_id cannot create a duplicate message');
select t_rows($$update public.messages set body='edited'$$, 0, 'senders cannot edit messages directly');
select t_rows($$delete from public.messages$$, 0, 'senders cannot delete messages directly');
select t_logout();

select t_login(:C);
select t_ok(t_count('select 1 from public.messages') = 0, 'outsider cannot read messages');
select t_denied($$insert into public.messages (conversation_id, sender_id, client_id, kind, body) select id, 'cccccccc-0000-0000-0000-000000000003', gen_random_uuid(), 'text', 'intruder' from conv$$, '42501', 'outsider cannot send into someone else''s conversation');
select t_denied($$select public.mark_read((select id from conv))$$, 'P0001', 'outsider cannot mark messages read');
select t_denied($$select public.delete_conversation((select id from conv))$$, 'P0001', 'outsider cannot delete the conversation');
select t_ok(t_count('select 1 from public.list_conversations()') = 0, 'outsider sees an empty conversation list');
select t_logout();

-- ══ Delivery / read receipts, unread counts ══
select t_login(:B);
select t_ok((select unread_count from public.list_conversations()) = 3, 'bob sees 3 unread messages');
select public.mark_delivered((select id from conv));
select t_ok(t_count('select 1 from public.messages where delivered_at is not null') = 3, 'mark_delivered stamps incoming messages');
select t_ok(t_count('select 1 from public.messages where read_at is not null') = 0, 'delivered does not imply read');
select public.mark_read((select id from conv));
select t_ok((select unread_count from public.list_conversations()) = 0, 'unread count resets after mark_read');
select t_logout();
select t_login(:A);
select t_ok(t_count('select 1 from public.messages where read_at is not null') = 3, 'sender sees read receipts');
select t_ok((select unread_count from public.list_conversations()) = 0, 'sender has no unread for own messages');
select t_logout();

-- ══ Blocking ══
select t_login(:B);
insert into public.blocks (blocker_id, blocked_id) values (:B, :A);
select t_denied($$insert into public.blocks (blocker_id, blocked_id) values ('aaaaaaaa-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000002')$$, '42501', 'cannot create a block on behalf of someone else');
select t_denied($$insert into public.blocks (blocker_id, blocked_id) values ('bbbbbbbb-0000-0000-0000-000000000002','bbbbbbbb-0000-0000-0000-000000000002')$$, '23514', 'cannot block yourself');
select t_logout();
select t_login(:A);
select t_ok(t_count('select 1 from public.blocks') = 0, 'blocked user cannot see who blocked them');
select t_denied($$insert into public.messages (conversation_id, sender_id, client_id, kind, body) select id, 'aaaaaaaa-0000-0000-0000-000000000001', gen_random_uuid(), 'text', 'still there?' from conv$$, '42501', 'blocked user cannot send messages');
select t_denied($$select public.get_or_create_conversation('bbbbbbbb-0000-0000-0000-000000000002')$$, 'P0001', 'blocked user cannot open a conversation');
select t_logout();
select t_login(:B);
select t_denied($$insert into public.messages (conversation_id, sender_id, client_id, kind, body) select id, 'bbbbbbbb-0000-0000-0000-000000000002', gen_random_uuid(), 'text', 'reply' from conv$$, '42501', 'blocker also cannot send while the block exists');
select t_ok((select i_blocked_partner from public.list_conversations()), 'blocker sees i_blocked_partner = true');
delete from public.blocks where blocker_id = :B;
insert into public.messages (conversation_id, sender_id, client_id, kind, body) select id, :B, gen_random_uuid(), 'text', 'welcome back' from conv;
select t_ok(true, 'messaging works again after unblock');
select t_logout();

-- ══ Delete conversation (per-user) ══
select t_login(:A);
select public.delete_conversation((select id from conv));
select t_ok(t_count('select 1 from public.list_conversations()') = 0, 'deleted conversation disappears from my list');
select t_ok(t_count('select 1 from public.messages') = 0, 'my old messages are hidden after delete');
select t_logout();
select t_login(:B);
select t_ok(t_count('select 1 from public.messages') = 4, 'partner keeps their full history (3 from alice incl. voice + 1 own)');
select t_logout();
select t_login(:B);
insert into public.messages (conversation_id, sender_id, client_id, kind, body) select id, :B, gen_random_uuid(), 'text', 'new after delete' from conv;
select t_logout();
select t_login(:A);
select t_ok(t_count('select 1 from public.messages') = 1, 'after delete only newer messages are visible');
select t_ok(t_count('select 1 from public.list_conversations()') = 1, 'conversation reappears when a new message arrives');
select t_logout();

-- ══ Reports ══
select t_login(:A);
insert into public.reports (reporter_id, reported_id, reason, details) values (:A, :B, 'spam', 'test');
select t_denied($$insert into public.reports (reporter_id, reported_id, reason) values ('cccccccc-0000-0000-0000-000000000003','bbbbbbbb-0000-0000-0000-000000000002','spam')$$, '42501', 'cannot file a report as someone else');
select t_denied($$insert into public.reports (reporter_id, reported_id, reason) values ('aaaaaaaa-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000002','made_up')$$, '23514', 'invalid report reason rejected');
select t_ok(t_count('select 1 from public.reports') = 0, 'users cannot read reports (write-only)');
select t_logout();

-- ══ Device tokens ══
select t_login(:A);
insert into public.device_tokens (user_id, token) values (:A, 'ExponentPushToken[aaa]');
select t_denied($$insert into public.device_tokens (user_id, token) values ('bbbbbbbb-0000-0000-0000-000000000002','ExponentPushToken[evil]')$$, '42501', 'cannot register a push token for another user');
select t_logout();
select t_login(:B);
select t_ok(t_count('select 1 from public.device_tokens') = 0, 'push tokens are private to their owner');
select t_logout();

-- ══ Storage: private voice bucket ══
select t_ok((select public from storage.buckets where id = 'voice-messages') = false, 'voice-messages bucket is not public');
select t_login(:A);
insert into storage.objects (bucket_id, name, owner) select 'voice-messages', id::text || '/clip1.m4a', :A from conv;
select t_ok(t_count($$select 1 from storage.objects$$) = 1, 'participant can upload and read voice file in the conversation folder');
select t_denied($$insert into storage.objects (bucket_id, name) values ('voice-messages', gen_random_uuid()::text || '/x.m4a')$$, '42501', 'cannot upload into a folder of a conversation you are not in');
select t_logout();
select t_login(:B);
select t_ok(t_count($$select 1 from storage.objects$$) = 1, 'other participant can read the voice file');
select t_logout();
select t_login(:C);
select t_ok(t_count($$select 1 from storage.objects$$) = 0, 'outsider cannot read voice files');
select t_denied($$insert into storage.objects (bucket_id, name) select 'voice-messages', id::text || '/evil.m4a' from conv$$, '42501', 'outsider cannot upload into the conversation folder');
select t_logout();
select t_anon();
select t_ok(t_count($$select 1 from storage.objects$$) = 0, 'anonymous users cannot read voice files');
select t_logout();

-- ══ RPC exposure ══
select t_anon();
select t_denied($$select public.list_conversations()$$, '42501', 'anonymous role cannot execute list_conversations');
select t_denied($$select public.get_or_create_conversation(gen_random_uuid())$$, '42501', 'anonymous role cannot execute get_or_create_conversation');
select t_logout();

\echo ALL DATABASE SECURITY TESTS PASSED
