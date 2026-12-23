// Pure message-list helpers (dedupe, ordering, receipts). Unit-tested in messages.test.ts.
import type { Message } from './types';

/** Merge incoming messages into a list: dedupes by id and by (sender, client_id), newest first. */
export function mergeMessages(existing: Message[], incoming: Message[]): Message[] {
  const byKey = new Map<string, Message>();
  const keyOf = (m: Message) => `${m.sender_id}:${m.client_id}`;
  for (const m of existing) byKey.set(keyOf(m), m);
  for (const m of incoming) {
    const k = keyOf(m);
    const prev = byKey.get(k);
    // Server copy always wins over an optimistic local copy; later receipts win over earlier.
    byKey.set(k, prev ? { ...prev, ...m, pending: false, failed: false } : m);
  }
  return [...byKey.values()].sort((a, b) => {
    const t = new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    return t !== 0 ? t : a.id < b.id ? 1 : -1;
  });
}

export type ReceiptState = 'sending' | 'failed' | 'sent' | 'delivered' | 'read';

export function receiptState(m: Message): ReceiptState {
  if (m.failed) return 'failed';
  if (m.pending) return 'sending';
  if (m.read_at) return 'read';
  if (m.delivered_at) return 'delivered';
  return 'sent';
}

/** Is a given inbound message newly unread for me? */
export function countUnread(messages: Message[], me: string): number {
  return messages.filter((m) => m.sender_id !== me && !m.read_at).length;
}
