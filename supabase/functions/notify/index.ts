// Supabase Edge Function: sends an Expo push notification when a message is inserted.
// Setup: Dashboard → Database → Webhooks → table `messages`, event INSERT → this function.
// Runs server-side, so the service-role key stays in Supabase secrets and never reaches the app.
// Expo's push service is free.
import { createClient } from 'jsr:@supabase/supabase-js@2';

Deno.serve(async (req) => {
  const { record } = await req.json();
  if (!record?.conversation_id) return new Response('ignored');

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  const { data: conv } = await admin.from('conversations').select('user_a,user_b').eq('id', record.conversation_id).single();
  if (!conv) return new Response('no conversation');
  const recipient = conv.user_a === record.sender_id ? conv.user_b : conv.user_a;

  const { data: blocked } = await admin.from('blocks').select('blocker_id').eq('blocker_id', recipient).eq('blocked_id', record.sender_id).maybeSingle();
  if (blocked) return new Response('blocked');

  const [{ data: sender }, { data: tokens }] = await Promise.all([
    admin.from('profiles').select('display_name').eq('id', record.sender_id).single(),
    admin.from('device_tokens').select('token').eq('user_id', recipient),
  ]);
  if (!tokens?.length) return new Response('no tokens');

  const body = record.kind === 'voice' ? '🎤 Voice message' : String(record.body ?? '').slice(0, 140);
  const res = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(tokens.map((t: { token: string }) => ({
      to: t.token, title: sender?.display_name ?? 'AN TALKS', body, channelId: 'messages', data: { conversationId: record.conversation_id },
    }))),
  });
  return new Response(await res.text(), { status: res.status });
});
