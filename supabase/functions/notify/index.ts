import { createClient } from 'jsr:@supabase/supabase-js@2';
import { buildPush, type StoredMessage } from './logic.ts';
Deno.serve(async (req) => {
 if (req.method !== 'POST') return new Response('method not allowed',{status:405});
 const authorization=req.headers.get('Authorization');
 if (!authorization) return new Response('unauthorized',{status:401});
 const userClient=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:authorization}},auth:{persistSession:false}});
 const {data:authData,error:authError}=await userClient.auth.getUser();
 if(authError||!authData.user) return new Response('unauthorized',{status:401});
 const payload=await req.json().catch(()=>null); const id=payload?.messageId;
 if(typeof id!=='string') return new Response('invalid message id',{status:400});
 const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}});
 const {data:msg}=await admin.from('messages').select('id,conversation_id,sender_id,kind').eq('id',id).maybeSingle();
 if(!msg) return new Response('no message',{status:404});
 if(msg.sender_id!==authData.user.id) return new Response('forbidden',{status:403});
 const {data:conv}=await admin.from('conversations').select('user_a,user_b').eq('id',msg.conversation_id).single();
 if(!conv) return new Response('no conversation',{status:404});
 const recipient=conv.user_a===msg.sender_id?conv.user_b:conv.user_a;
 const {data:blocked}=await admin.from('blocks').select('blocker_id').eq('blocker_id',recipient).eq('blocked_id',msg.sender_id).maybeSingle();
 if(blocked) return new Response('blocked');
 const [{data:sender},{data:tokens}]=await Promise.all([
  admin.from('profiles').select('display_name').eq('id',msg.sender_id).single(),
  admin.from('device_tokens').select('token').eq('user_id',recipient),
 ]);
 const pushes=buildPush(msg as StoredMessage,sender?.display_name??null,(tokens??[]).map((t:{token:string})=>t.token));
 if(pushes.length===0) return new Response('no tokens');
 const res=await fetch('https://exp.host/--/api/v2/push/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(pushes)});
 return new Response(await res.text(),{status:res.status});
});
