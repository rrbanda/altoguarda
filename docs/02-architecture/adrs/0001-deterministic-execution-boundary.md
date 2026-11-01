# ADR-0001: Deterministic execution authority
**Status:** ACCEPTED  
**Date:** 2026-10-31  
**Resolved by:** DEC-08 (approval UX), DEC-01 (broker), DEC-06 (risk caps)

## Decision
Agent orchestration can generate structured trade proposals but cannot directly send live orders or access live trade credentials. An independent typed risk/approval/execution path enforces exact order approval, policy checks, idempotency and reconciliation.

## Rationale
Natural-language model outputs are nondeterministic, prompt-injectable and cannot be the sole authorization for irreversible financial side effects.

## Consequences
More components and review friction; substantially stronger safety, auditability, replay behavior and testability. Broker write interfaces are never generic public tools to the LLM.
