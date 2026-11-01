/**
 * SWR hooks for proposals
 */

"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/api/fetcher";

interface ProposalsResponse {
  proposals: Record<string, unknown>[];
}

export function useProposals(filters?: { status?: string; limit?: number }) {
  const params = new URLSearchParams();
  if (filters?.status) params.set("status", filters.status);
  if (filters?.limit) params.set("limit", filters.limit.toString());

  const qs = params.toString();
  const key = `/api/proposals${qs ? `?${qs}` : ""}`;

  return useSWR<ProposalsResponse>(key, fetcher, { refreshInterval: 5_000 });
}

export function useProposal(proposalId: string | null) {
  return useSWR(
    proposalId ? `/api/proposals/${proposalId}` : null,
    fetcher,
    { refreshInterval: 3_000 }
  );
}
