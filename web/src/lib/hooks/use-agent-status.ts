/**
 * SWR hook for agent health status
 */

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";
import type { AgentStatus } from "@/app/api/agent-status/route";

export type { AgentStatus };

export function useAgentStatus() {
  return useSWR<AgentStatus>("/api/agent-status", fetcher, {
    refreshInterval: 30_000,
    errorRetryCount: 2,
    dedupingInterval: 15_000,
  });
}
