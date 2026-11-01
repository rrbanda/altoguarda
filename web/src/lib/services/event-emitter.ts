/**
 * Event Emitter — lightweight pub/sub for internal events
 *
 * Uses PostgreSQL LISTEN/NOTIFY for cross-process communication.
 * In-process listeners for immediate reaction.
 */

import { db } from "@/lib/db";
import { sql } from "drizzle-orm";

type EventHandler = (payload: Record<string, unknown>) => void | Promise<void>;

const listeners = new Map<string, Set<EventHandler>>();

/** Register a handler for an event type */
export function onEvent(eventType: string, handler: EventHandler): () => void {
  if (!listeners.has(eventType)) {
    listeners.set(eventType, new Set());
  }
  listeners.get(eventType)!.add(handler);

  // Return unsubscribe function
  return () => {
    listeners.get(eventType)?.delete(handler);
  };
}

/** Emit an event — notifies in-process listeners and sends PG NOTIFY */
export async function emitEvent(
  eventType: string,
  payload: Record<string, unknown>
): Promise<void> {
  // In-process listeners
  const handlers = listeners.get(eventType);
  if (handlers) {
    for (const handler of handlers) {
      try {
        await handler(payload);
      } catch (err) {
        console.error(`[event] Handler error for ${eventType}:`, err);
      }
    }
  }

  // PostgreSQL NOTIFY for cross-process
  try {
    const channel = eventType.replace(/\./g, "_");
    const message = JSON.stringify(payload);
    await db.execute(
      sql`SELECT pg_notify(${channel}, ${message})`
    );
  } catch (err) {
    console.error(`[event] PG NOTIFY error for ${eventType}:`, err);
  }
}
