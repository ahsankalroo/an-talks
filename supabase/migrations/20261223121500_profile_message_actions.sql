-- Applied to production on 2026-12-23; retained here for reproducible deployments.
alter table public.profiles drop constraint if exists profiles_check;
alter table public.profiles add constraint profiles_avatar_url_check check (
 avatar_url is null or avatar_url ~ (
  '^https://iaaondzxuomfvequfjay[.]supabase[.]co/storage/v1/object/public/avatars/'
  || id::text || '/([0-9a-f-]{36}|[0-9]+)[.](jpg|png|webp)$'
 )
);
alter table public.messages add column if not exists edited_at timestamptz;
create table if not exists public.message_user_deletions (
 user_id uuid not null references auth.users(id) on delete cascade,
 message_id uuid not null references public.messages(id) on delete cascade,
 deleted_at timestamptz not null default now(),
 primary key(user_id,message_id)
);
alter table public.message_user_deletions enable row level security;
drop policy if exists message_user_deletions_read on public.message_user_deletions;
create policy message_user_deletions_read on public.message_user_deletions for select to authenticated using(user_id=auth.uid());
drop policy if exists message_user_deletions_insert on public.message_user_deletions;
create policy message_user_deletions_insert on public.message_user_deletions for insert to authenticated
 with check(user_id=auth.uid() and exists(select 1 from public.messages m where m.id=message_id and public.is_participant(m.conversation_id)));
drop policy if exists messages_read on public.messages;
create policy messages_read on public.messages for select to authenticated using(
 public.is_participant(conversation_id)
 and created_at > coalesce((select hidden_before from public.conversation_participants p where p.conversation_id=messages.conversation_id and p.user_id=auth.uid()),'epoch')
 and not exists(select 1 from public.message_user_deletions d where d.message_id=messages.id and d.user_id=auth.uid())
);
drop policy if exists messages_update_own_text on public.messages;
create policy messages_update_own_text on public.messages for update to authenticated
 using(sender_id=auth.uid() and kind='text' and public.is_participant(conversation_id))
 with check(sender_id=auth.uid() and kind='text' and public.is_participant(conversation_id));
drop policy if exists messages_delete_own on public.messages;
create policy messages_delete_own on public.messages for delete to authenticated
 using(sender_id=auth.uid() and public.is_participant(conversation_id));
revoke update on public.messages from authenticated;
grant update(body,edited_at) on public.messages to authenticated;
