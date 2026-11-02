/**
 * Shared in-memory event bus for scan streaming.
 *
 * The scan trigger route parses Hermes streaming events and pushes
 * per-symbol progress here. The SSE stream route subscribes and
 * relays events to the browser for live progress display.
 */

export interface ScanEvent {
  event: string;
  data: Record<string, unknown>;
}

interface ScanStream {
  events: ScanEvent[];
  listeners: Set<(event: ScanEvent) => void>;
  completed: boolean;
}

// Use globalThis to survive Next.js HMR and ensure a single Map
// is shared across all route handlers in the same Node.js process.
const globalForScans = globalThis as unknown as {
  __scanStreams?: Map<string, ScanStream>;
};
if (!globalForScans.__scanStreams) {
  globalForScans.__scanStreams = new Map();
}
const streams = globalForScans.__scanStreams;

export function createScanStream(scanId: string): ScanStream {
  const existing = streams.get(scanId);
  if (existing) existing.listeners.clear();
  const stream: ScanStream = {
    events: [],
    listeners: new Set(),
    completed: false,
  };
  streams.set(scanId, stream);
  return stream;
}

export function getScanStream(scanId: string): ScanStream | undefined {
  return streams.get(scanId);
}

export function pushScanEvent(scanId: string, evt: ScanEvent) {
  const stream = streams.get(scanId);
  if (!stream) return;
  stream.events.push(evt);
  for (const listener of stream.listeners) {
    try {
      listener(evt);
    } catch {
      // Don't let one listener break others
    }
  }
  if (evt.event === "scan.complete" || evt.event === "scan.error") {
    stream.completed = true;
    setTimeout(() => streams.delete(scanId), 5 * 60 * 1000);
  }
}

export function subscribeScan(
  scanId: string,
  callback: (event: ScanEvent) => void
): () => void {
  const stream = streams.get(scanId);
  if (!stream) return () => {};
  stream.listeners.add(callback);
  return () => {
    stream.listeners.delete(callback);
  };
}

/**
 * Infer which symbol the agent is currently analyzing from tool names
 * or text content. The agent calls tools like get_tv_analysis(symbol=NVDA).
 */
export function inferSymbolFromText(text: string, universe: string[]): string | null {
  for (const sym of universe) {
    if (text.includes(sym)) return sym;
  }
  return null;
}
