export type StoredMessage={id:string;conversation_id:string;sender_id:string;kind:'text'|'voice'};
export function buildPush(msg:StoredMessage,senderName:string|null,tokens:string[]){
 return tokens.map((to)=>({to,title:senderName??'AN TALKS',body:msg.kind==='voice'?'Sent you a voice message':'Sent you a message',channelId:'messages',data:{conversationId:msg.conversation_id}}));
}
