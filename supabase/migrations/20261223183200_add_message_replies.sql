-- Persist WhatsApp-style reply references for both text and voice messages.
alter table public.messages
  add column if not exists reply_to uuid null references public.messages(id) on delete set null;
create index if not exists messages_reply_to_idx
  on public.messages(reply_to) where reply_to is not null;
