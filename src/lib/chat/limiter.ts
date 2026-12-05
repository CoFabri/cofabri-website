import { limiterKey } from '@/lib/signup-limiter';

// Per-IP brake on chat messages (/api/chat), which cost model spend. Held in memory, so it is per
// server instance (same as the signup limiter); cofabri-api's own chat limits are the backstop.
const WINDOW_MS = 5 * 60 * 1000;
export const CHAT_MAX_PER_IP = 20;
const MAX_TRACKED_IPS = 5_000;
const windows = new Map<string, { count: number; resetAt: number }>();

/** Synchronous, so a parallel burst cannot all pass. Returns false when this IP is over budget. */
export function tryConsumeChat(ip: string, now: number): boolean {
  const key = limiterKey(ip);
  const entry = windows.get(key);
  if (!entry || entry.resetAt <= now) {
    windows.delete(key);
    // Never fails closed on capacity: drop the oldest entry instead.
    if (windows.size >= MAX_TRACKED_IPS) windows.delete(windows.keys().next().value as string);
    windows.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  if (entry.count >= CHAT_MAX_PER_IP) return false;
  entry.count += 1;
  return true;
}

/** Test hook. */
export function resetChatLimiter(): void {
  windows.clear();
}
