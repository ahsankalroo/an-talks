import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeMessages, receiptState, countUnread } from './messages';
import { formatDuration, formatListTime, initials } from './format';
import type { Message } from './types';

const base = (o: Partial<Message>): Message => ({
  id: 'id', conversation_id: 'c', sender_id: 'me', client_id: 'k1', kind: 'text', body: 'hi',
  voice_path: null, voice_duration_ms: null, created_at: '2026-01-01T10:00:00Z',
  delivered_at: null, read_at: null, ...o,
});

test('optimistic message is replaced by server copy (no duplicate)', () => {
  const optimistic = base({ id: 'local-1', pending: true });
  const server = base({ id: 'srv-1' });
  const merged = mergeMessages([optimistic], [server]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].id, 'srv-1');
  assert.equal(merged[0].pending, false);
});

test('realtime echo of an already-present message does not duplicate', () => {
  const m = base({ id: 'srv-1' });
  assert.equal(mergeMessages([m], [m]).length, 1);
});

test('receipt updates merge into existing message', () => {
  const m = base({ id: 's' });
  const merged = mergeMessages([m], [{ ...m, delivered_at: '2026-01-01T10:00:05Z', read_at: '2026-01-01T10:00:09Z' }]);
  assert.equal(receiptState(merged[0]), 'read');
});

test('ordering is newest first', () => {
  const a = base({ id: 'a', client_id: 'a', created_at: '2026-01-01T10:00:00Z' });
  const b = base({ id: 'b', client_id: 'b', created_at: '2026-01-01T11:00:00Z' });
  assert.deepEqual(mergeMessages([a], [b]).map((m) => m.id), ['b', 'a']);
});

test('same client_id from different senders is not treated as duplicate', () => {
  const a = base({ id: 'a', sender_id: 'me' });
  const b = base({ id: 'b', sender_id: 'them' });
  assert.equal(mergeMessages([a], [b]).length, 2);
});

test('receiptState', () => {
  assert.equal(receiptState(base({ failed: true })), 'failed');
  assert.equal(receiptState(base({ pending: true })), 'sending');
  assert.equal(receiptState(base({})), 'sent');
  assert.equal(receiptState(base({ delivered_at: 'x' })), 'delivered');
  assert.equal(receiptState(base({ delivered_at: 'x', read_at: 'y' })), 'read');
});

test('countUnread ignores own and read messages', () => {
  const ms = [base({ sender_id: 'me' }), base({ sender_id: 'them', client_id: '2' }), base({ sender_id: 'them', client_id: '3', read_at: 'x' })];
  assert.equal(countUnread(ms, 'me'), 1);
});

test('formatDuration', () => {
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatDuration(5400), '0:05');
  assert.equal(formatDuration(65000), '1:05');
});

test('formatListTime yesterday and initials', () => {
  const now = new Date('2026-03-10T12:00:00');
  assert.equal(formatListTime('2026-03-09T09:00:00', now), 'Yesterday');
  assert.equal(initials('Ali Nawaz Khan'), 'AK');
  assert.equal(initials('  '), '?');
});
