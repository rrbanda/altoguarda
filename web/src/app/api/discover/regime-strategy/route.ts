import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getCurrentRegime } from "@/lib/services/regime-classifier";
import { regimeThresholds } from "@/lib/services/scoring-engine";

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const regimeData = await getCurrentRegime();
    const thresholds = regimeThresholds(regimeData.regime);

    return NextResponse.json({
      regime: regimeData.regime,
      spyChange: regimeData.spyChange ?? null,
      vixLevel: regimeData.vixLevel ?? null,
      ...thresholds,
    });
  } catch {
    const fallback = regimeThresholds("MODERATE");
    return NextResponse.json({
      regime: "MODERATE",
      spyChange: null,
      vixLevel: null,
      ...fallback,
    });
  }
}
