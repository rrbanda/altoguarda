/**
 * GET /api/agent-status — poll Hermes agent health
 *
 * Returns gateway state, active sessions, component health, and resource usage.
 * Cached for 15 seconds to avoid hammering the agent.
 */

import { connection } from "next/server";

/**
 * Read at request time — not module scope — so the runtime env var
 * is used instead of the empty build-time value.
 */
function dashboardUrl(): string {
  return process.env.HERMES_DASHBOARD_URL || "";
}
const CACHE_TTL_MS = 15_000;

interface CachedStatus {
  data: AgentStatus;
  fetchedAt: number;
}

export interface AgentStatus {
  online: boolean;
  overall: "ok" | "degraded" | "offline";
  gatewayState: string | null;
  activeSessions: number;
  activeAgents: number;
  components: {
    gateway: { status: string; state: string } | null;
    platforms: { configured: number; connected: number } | null;
    storage: { status: string } | null;
  };
  memory: { percent: number; pressure: string } | null;
  disk: { percent: number; pressure: string } | null;
}

let _cached: CachedStatus | null = null;

export async function GET() {
  await connection();

  if (_cached && Date.now() - _cached.fetchedAt < CACHE_TTL_MS) {
    return Response.json(_cached.data);
  }

  const url = dashboardUrl();
  if (!url) {
    console.warn("[agent-status] HERMES_DASHBOARD_URL not set");
    return Response.json(offlineStatus());
  }

  try {
    const target = `${url}/api/status`;
    const resp = await fetch(target, {
      signal: AbortSignal.timeout(5_000),
    });

    if (!resp.ok) {
      console.warn(`[agent-status] ${target} returned ${resp.status}`);
      return Response.json(offlineStatus());
    }

    const raw = (await resp.json()) as Record<string, unknown>;
    const components = (raw.components ?? {}) as Record<
      string,
      Record<string, unknown>
    >;

    const status: AgentStatus = {
      online: Boolean(raw.gateway_running),
      overall:
        raw.overall === "ok"
          ? "ok"
          : raw.gateway_running
            ? "degraded"
            : "offline",
      gatewayState:
        typeof raw.gateway_state === "string"
          ? raw.gateway_state
          : null,
      activeSessions:
        typeof raw.active_sessions === "number"
          ? raw.active_sessions
          : 0,
      activeAgents:
        typeof raw.active_agents === "number" ? raw.active_agents : 0,
      components: {
        gateway: components.gateway
          ? {
              status: String(components.gateway.status),
              state: String(components.gateway.state),
            }
          : null,
        platforms: components.platforms
          ? {
              configured: Number(
                components.platforms.configured ?? 0
              ),
              connected: Number(
                components.platforms.connected ?? 0
              ),
            }
          : null,
        storage: components.storage
          ? { status: String(components.storage.status) }
          : null,
      },
      memory:
        raw.memory && typeof raw.memory === "object"
          ? {
              percent: Number(
                (raw.memory as Record<string, unknown>).percent ?? 0
              ),
              pressure: String(
                (raw.memory as Record<string, unknown>).pressure ??
                  "unknown"
              ),
            }
          : null,
      disk:
        raw.disk && typeof raw.disk === "object"
          ? {
              percent: Number(
                (raw.disk as Record<string, unknown>).percent ?? 0
              ),
              pressure: String(
                (raw.disk as Record<string, unknown>).pressure ??
                  "unknown"
              ),
            }
          : null,
    };

    _cached = { data: status, fetchedAt: Date.now() };
    return Response.json(status);
  } catch (err) {
    console.error("[agent-status] fetch failed:", (err as Error).message);
    return Response.json(offlineStatus());
  }
}

function offlineStatus(): AgentStatus {
  return {
    online: false,
    overall: "offline",
    gatewayState: null,
    activeSessions: 0,
    activeAgents: 0,
    components: { gateway: null, platforms: null, storage: null },
    memory: null,
    disk: null,
  };
}
