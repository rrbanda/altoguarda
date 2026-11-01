import type { RegimeData } from "@/types/trading";

export const mockRegime: RegimeData = {
  current: "RISK_ON",
  spyChange: 0.42,
  qqqChange: 0.68,
  iwmChange: -0.15,
  vix: 13.2,
  vixTrend: [14.1, 13.8, 13.5, 13.9, 13.2],
  breadthAbove200: 64,
  breadthAbove50: 58,
  sectorParticipation: 7,
  totalSectors: 11,
  lastUpdated: "2026-10-31T21:29:15Z",
};
