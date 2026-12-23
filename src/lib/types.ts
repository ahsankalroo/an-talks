export type Profile = {
  id: string;
  username: string;
  display_name: string;
  bio: string;
  avatar_url: string | null;
  created_at?: string;
};

export type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  client_id: string;
  kind: 'text' | 'voice';
  body: string | null;
  voice_path: string | null;
  voice_duration_ms: number | null;
  created_at: string;
  delivered_at: string | null;
  read_at: string | null;
  // client-only flags for optimistic sends
  pending?: boolean;
  failed?: boolean;
};

export type ConversationRow = {
  conversation_id: string;
  partner_id: string;
  partner_username: string;
  partner_display_name: string;
  partner_avatar_url: string | null;
  last_kind: 'text' | 'voice';
  last_body: string | null;
  last_voice_duration_ms: number | null;
  last_sender_id: string;
  last_created_at: string;
  unread_count: number;
  i_blocked_partner: boolean;
};

export type IncomingMessageRequest = { id: string; sender_id: string; created_at: string; profile: Profile };

export type ReportReason = 'spam' | 'harassment' | 'inappropriate' | 'impersonation' | 'other';

export type RootStackParamList = {
  Splash: undefined;
  Onboarding: undefined;
  Register: undefined;
  Login: undefined;
  ProfileSetup: undefined;
  Chats: undefined;
  Search: undefined;
  MessageRequests: undefined;
  Chat: { conversationId: string; partner: Profile };
  UserProfile: { profile: Profile; conversationId?: string };
  Settings: undefined;
  EditProfile: undefined;
  BlockedUsers: undefined;
  ReportUser: { profile: Profile; conversationId?: string };
};
