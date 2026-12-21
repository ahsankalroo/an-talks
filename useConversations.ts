import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { ConversationRow } from '../lib/types';
import { useAuth } from '../context/AuthContext';

/** Conversation list with unread counts, kept fresh by Realtime. Also marks incoming messages "delivered". */
export function useConversations() {
  const { session } = useAuth();
  const me = session?.user.id;
  const [rows, setRows] = useState<ConversationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    const { data, error: err } = await supabase.rpc('list_conversations');
    if (err) {
      setError('Could not load your chats. Pull down to retry.');
    } else {
      setError(null);
      setRows(((data ?? []) as ConversationRow[]).map((r) => ({ ...r, unread_count: Number(r.unread_count) })));
    }
    setLoading(false);
  }, []);

  const reloadSoon = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(load, 250); // coalesce bursts of events
  }, [load]);

  useEffect(() => {
    if (!me) return;
    load();
    const channel = supabase.channel(`inbox:${me}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        const m = payload.new as { conversation_id: string; sender_id: string };
        if (m.sender_id !== me) {
          // Message reached this device → delivered.
          supabase.rpc('mark_delivered', { conv: m.conversation_id }).then(() => undefined);
        }
        reloadSoon();
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, reloadSoon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'blocks' }, reloadSoon)
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') load(); // also covers reconnects
      });
    return () => {
      if (timer.current) clearTimeout(timer.current);
      supabase.removeChannel(channel);
    };
  }, [me, load, reloadSoon]);

  return { rows, loading, error, reload: load, setRows };
}
