import type { SupabaseClient } from '@supabase/supabase-js';

export type SessionBroadcastEvent =
  | 'state_changed'
  | 'participants_updated'
  | 'answer_submitted';

export function getSessionChannelName(joinCode: string): string {
  return `quizpace-session-${joinCode.trim()}`;
}

export async function broadcastSessionEvent(
  supabase: SupabaseClient,
  joinCode: string,
  event: SessionBroadcastEvent,
  payload: Record<string, unknown> = {}
): Promise<void> {
  const channelName = getSessionChannelName(joinCode);
  const channel = supabase.channel(channelName);
  try {
    await channel.send({
      type: 'broadcast',
      event,
      payload: {
        ...payload,
        ts: Date.now(),
      },
    });
  } catch {
    // Abaikan kegagalan broadcast sementara; fallback state sync tetap menjamin konsistensi.
  } finally {
    await supabase.removeChannel(channel);
  }
}

export function generateSixDigitCode(): string {
  const min = 100000;
  const max = 999999;
  return String(Math.floor(Math.random() * (max - min + 1)) + min);
}
