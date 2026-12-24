import { supabase } from './supabase';
import type { ReportReason } from './types';
import { posthog } from './posthog';

type Result = { error: string | null };

export async function openConversation(otherId: string): Promise<{ id: string | null; error: string | null }> {
  const { data, error } = await supabase.rpc('get_or_create_conversation', { other: otherId });
  if (error) {
    if (/blocked/i.test(error.message)) return { id: null, error: "You can't message this user." };
    return { id: null, error: 'Could not open the chat. Please try again.' };
  }
  return { id: data as string, error: null };
}

export async function blockUser(me: string, otherId: string): Promise<Result> {
  const { error } = await supabase.from('blocks').insert({ blocker_id: me, blocked_id: otherId });
  if (error && error.code !== '23505') return { error: 'Could not block this user. Please try again.' };
  if (!error) posthog?.capture('user_blocked');
  return { error: null };
}

export async function unblockUser(me: string, otherId: string): Promise<Result> {
  const { error } = await supabase.from('blocks').delete().eq('blocker_id', me).eq('blocked_id', otherId);
  return { error: error ? 'Could not unblock this user. Please try again.' : null };
}

export async function isBlockedByMe(me: string, otherId: string): Promise<boolean> {
  const { data } = await supabase.from('blocks').select('blocked_id').eq('blocker_id', me).eq('blocked_id', otherId).maybeSingle();
  return Boolean(data);
}

export async function deleteConversation(conversationId: string): Promise<Result> {
  const { error } = await supabase.rpc('delete_conversation', { conv: conversationId });
  if (!error) posthog?.capture('conversation_deleted');
  return { error: error ? 'Could not delete this conversation. Please try again.' : null };
}

export async function reportUser(me: string, reportedId: string, reason: ReportReason, details: string): Promise<Result> {
  const { error } = await supabase.from('reports').insert({
    reporter_id: me, reported_id: reportedId, reason, details: details.trim().slice(0, 500),
  });
  if (!error) posthog?.capture('user_reported', { reason, has_details: Boolean(details.trim()) });
  return { error: error ? 'Could not send your report. Please try again.' : null };
}


export async function sendMessageRequest(otherId: string): Promise<{ id: string | null; error: string | null }> {
  const { data, error } = await supabase.rpc('send_message_request', { other: otherId });
  if (error) {
    if (/blocked/i.test(error.message)) return { id: null, error: "You can't message this user." };
    return { id: null, error: 'Could not send the request. Please try again.' };
  }
  return { id: data as string, error: null };
}

export async function respondMessageRequest(requestId: string, accept: boolean): Promise<{ conversationId: string | null; error: string | null }> {
  const { data, error } = await supabase.rpc('respond_message_request', { request_id: requestId, accept });
  if (error) return { conversationId: null, error: 'Could not update this request. Please try again.' };
  return { conversationId: data as string | null, error: null };
}
