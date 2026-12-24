import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import * as Crypto from 'expo-crypto';
import { supabase } from '../lib/supabase';
import type { Message } from '../lib/types';
import { mergeMessages } from '../lib/messages';
import { validateMessageBody } from '../lib/validation';
import { posthog } from '../lib/posthog';

const PAGE = 40;
type VoiceDraft = { uri: string; durationMs: number };
function friendlySendError(code?: string): string {
  if (code === '42501') return "Message not sent. You can't message this user.";
  return 'Message not sent. Tap to retry.';
}

export function useChat(conversationId: string, me: string) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [online, setOnline] = useState(true);
  const messagesRef = useRef<Message[]>([]);
  const voiceDrafts = useRef(new Map<string, VoiceDraft>());
  const inFlight = useRef(new Set<string>());
  messagesRef.current = messages;
  const apply = useCallback((incoming: Message[]) => setMessages((prev) => mergeMessages(prev, incoming)), []);
  const markRead = useCallback(() => { supabase.rpc('mark_read', { conv: conversationId }).then(() => undefined); }, [conversationId]);

  const fetchLatest = useCallback(async () => {
    const { data, error: err } = await supabase.from('messages').select('*').eq('conversation_id', conversationId).order('created_at', { ascending: false }).limit(PAGE);
    if (err) { setError('Could not load messages.'); setLoading(false); return; }
    setError(null); apply((data ?? []) as Message[]); setHasMore((data ?? []).length === PAGE); setLoading(false); markRead();
  }, [conversationId, apply, markRead]);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    const oldest = messagesRef.current.filter((m) => !m.pending).slice(-1)[0];
    if (!oldest) return;
    setLoadingMore(true);
    const { data } = await supabase.from('messages').select('*').eq('conversation_id', conversationId).lt('created_at', oldest.created_at).order('created_at', { ascending: false }).limit(PAGE);
    apply((data ?? []) as Message[]); setHasMore((data ?? []).length === PAGE); setLoadingMore(false);
  }, [conversationId, hasMore, loadingMore, apply]);

  useEffect(() => {
    fetchLatest();
    const channel = supabase.channel(`chat:${conversationId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` }, (payload) => {
        const m = payload.new as Message; apply([m]); if (m.sender_id !== me) markRead();
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` }, (payload) => apply([payload.new as Message]))
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` }, (payload) => {
        const id = (payload.old as { id?: string }).id; if (id) setMessages((prev) => prev.filter((m) => m.id !== id));
      })
      .subscribe((status) => { if (status === 'SUBSCRIBED') fetchLatest(); });
    return () => { supabase.removeChannel(channel); };
  }, [conversationId, me, apply, fetchLatest, markRead]);

  useEffect(() => {
    const unsubNet = NetInfo.addEventListener((s) => {
      const ok = Boolean(s.isConnected && s.isInternetReachable !== false);
      setOnline((prev) => { if (!prev && ok) fetchLatest(); return ok; });
    });
    const unsubApp = AppState.addEventListener('change', (st) => { if (st === 'active') fetchLatest(); });
    return () => { unsubNet(); unsubApp.remove(); };
  }, [fetchLatest]);

  const optimistic = useCallback((patch: Partial<Message> & { client_id: string; kind: Message['kind'] }): Message => ({
    id: `local-${patch.client_id}`, conversation_id: conversationId, sender_id: me, body: null, voice_path: null,
    voice_duration_ms: null, created_at: new Date().toISOString(), delivered_at: null, read_at: null, pending: true, ...patch,
  }), [conversationId, me]);

  const insertMessage = useCallback(async (m: Message): Promise<string | null> => {
    const { data, error: err } = await supabase.from('messages').insert({
      conversation_id: conversationId, sender_id: me, client_id: m.client_id, kind: m.kind,
      body: m.body, voice_path: m.voice_path, voice_duration_ms: m.voice_duration_ms, reply_to: m.reply_to ?? null,
    }).select('*').single();
    if (err) {
      if (err.code === '23505') { await fetchLatest(); return null; }
      posthog?.logger.warn('message insert failed', { kind: m.kind, error_code: err.code || 'unknown' });
      return friendlySendError(err.code);
    }
    apply([data as Message]);
    posthog?.capture('message_sent', { kind: m.kind, is_reply: Boolean(m.reply_to), voice_duration_ms: m.voice_duration_ms });
    void supabase.functions.invoke('notify', { body: { messageId: (data as Message).id } });
    return null;
  }, [conversationId, me, apply, fetchLatest]);

  const sendText = useCallback(async (raw: string, existing?: Message, replyTo?: string): Promise<string | null> => {
    const invalid = validateMessageBody(raw); if (invalid) return invalid;
    const client_id = existing?.client_id ?? Crypto.randomUUID();
    if (inFlight.current.has(client_id)) return null;
    inFlight.current.add(client_id);
    const local = existing ? { ...existing, pending: true, failed: false } : optimistic({ client_id, kind: 'text', body: raw.trim(), reply_to: replyTo ?? null });
    apply([local]);
    try {
      const err = await insertMessage(local);
      if (err) { apply([{ ...local, pending: false, failed: true }]); posthog?.capture('message_send_failed', { kind: 'text', is_retry: Boolean(existing) }); }
      return err;
    }
    finally { inFlight.current.delete(client_id); }
  }, [apply, insertMessage, optimistic]);

  const sendVoice = useCallback(async (draft: VoiceDraft, existing?: Message, replyTo?: string): Promise<string | null> => {
    const client_id = existing?.client_id ?? Crypto.randomUUID();
    if (inFlight.current.has(client_id)) return null;
    inFlight.current.add(client_id);
    const path = existing?.voice_path ?? `${conversationId}/${client_id}.m4a`;
    voiceDrafts.current.set(client_id, draft);
    const local = existing ? { ...existing, pending: true, failed: false } : optimistic({ client_id, kind: 'voice', voice_path: path, voice_duration_ms: Math.max(1, Math.round(draft.durationMs)), reply_to: replyTo ?? null });
    apply([local]);
    const fail = (msg: string) => {
      apply([{ ...local, pending: false, failed: true }]);
      posthog?.capture('message_send_failed', { kind: 'voice', is_retry: Boolean(existing) });
      return msg;
    };
    try {
      const res = await fetch(draft.uri); const bytes = await res.arrayBuffer();
      const { error: upErr } = await supabase.storage.from('voice-messages').upload(path, bytes, { contentType: 'audio/mp4', upsert: false });
      if (upErr && !/already exists|duplicate/i.test(upErr.message)) {
        posthog?.logger.warn('voice message upload failed', { is_retry: Boolean(existing) });
        return fail('Voice message not sent. Upload failed. Tap to retry.');
      }
      const err = await insertMessage(local); if (err) return fail(err);
      voiceDrafts.current.delete(client_id); return null;
    } catch { return fail('Voice message not sent. Check your connection and tap to retry.'); }
    finally { inFlight.current.delete(client_id); }
  }, [conversationId, apply, insertMessage, optimistic]);

  const retry = useCallback(async (m: Message): Promise<string | null> => {
    if (m.kind === 'text') return sendText(m.body ?? '', m);
    const draft = voiceDrafts.current.get(m.client_id);
    if (!draft) return 'This recording is no longer available. Please record it again.';
    return sendVoice(draft, m);
  }, [sendText, sendVoice]);

  const editMessage = useCallback(async (messageId: string, body: string): Promise<string | null> => {
    const { data, error: err } = await supabase.from('messages').update({ body: body.trim(), edited_at: new Date().toISOString() }).eq('id', messageId).eq('sender_id', me).select('*').single();
    if (err) return `Could not edit message: ${err.message}`;
    apply([data as Message]); return null;
  }, [me, apply]);

  const deleteForMe = useCallback(async (messageId: string): Promise<string | null> => {
    const { error: err } = await supabase.from('message_user_deletions').insert({ user_id: me, message_id: messageId });
    if (err && err.code !== '23505') return `Could not delete message: ${err.message}`;
    setMessages((prev) => prev.filter((m) => m.id !== messageId)); return null;
  }, [me]);

  const deleteForEveryone = useCallback(async (messageId: string): Promise<string | null> => {
    const { data, error: err } = await supabase.from('messages').delete().eq('id', messageId).eq('sender_id', me).select('id').maybeSingle();
    if (err) return `Could not delete message: ${err.message}`;
    if (!data) return 'Only the sender can delete this message for everyone.';
    setMessages((prev) => prev.filter((m) => m.id !== messageId)); return null;
  }, [me]);

  const discardFailed = useCallback((m: Message) => {
    voiceDrafts.current.delete(m.client_id); setMessages((prev) => prev.filter((x) => x.client_id !== m.client_id));
  }, []);

  return { messages, loading, loadingMore, hasMore, error, online, loadMore, reload: fetchLatest, sendText, sendVoice, retry, discardFailed, editMessage, deleteForMe, deleteForEveryone };
}
