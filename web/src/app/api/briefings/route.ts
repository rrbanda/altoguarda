/**
 * GET  /api/briefings — list briefings by type + date range
 * POST /api/briefings — agent writes a new briefing
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import {
  listBriefings,
  getLatestBriefing,
  createBriefing,
  isValidBriefingType,
  type BriefingType,
} from "@/lib/services/briefing-service";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const params = req.nextUrl.searchParams;
  const type = params.get("type")?.toUpperCase();
  const from = params.get("from");
  const to = params.get("to");
  const latest = params.get("latest") === "true";

  if (type && !isValidBriefingType(type)) {
    return NextResponse.json(
      { error: `Invalid type. Must be one of: MORNING, EOD, WEEKLY, MONTHLY, QUARTERLY` },
      { status: 400 }
    );
  }

  try {
    if (latest && type) {
      const briefing = await getLatestBriefing(type as BriefingType);
      return NextResponse.json({ briefing });
    }

    const briefings = await listBriefings({
      type: type as BriefingType | undefined,
      from: from ?? undefined,
      to: to ?? undefined,
    });

    return NextResponse.json({ briefings });
  } catch (err) {
    console.error("[briefings] GET error:", err);
    return NextResponse.json(
      { error: "Failed to fetch briefings" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const body = await req.json();
    const { type, targetDate, hermesSessionId, regime, summary, sections, actionItems, metadata } = body;

    if (!type || !isValidBriefingType(type.toUpperCase())) {
      return NextResponse.json(
        { error: "type is required (MORNING, EOD, WEEKLY, MONTHLY, QUARTERLY)" },
        { status: 400 }
      );
    }

    if (!targetDate || !/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
      return NextResponse.json(
        { error: "targetDate is required (YYYY-MM-DD)" },
        { status: 400 }
      );
    }

    if (!sections || !Array.isArray(sections) || sections.length === 0) {
      return NextResponse.json(
        { error: "sections is required (non-empty array of {title, content})" },
        { status: 400 }
      );
    }

    for (const s of sections) {
      if (!s.title || !s.content) {
        return NextResponse.json(
          { error: "Each section must have title and content" },
          { status: 400 }
        );
      }
    }

    const briefing = await createBriefing({
      type: type.toUpperCase() as BriefingType,
      targetDate,
      hermesSessionId,
      regime,
      summary,
      sections,
      actionItems,
      metadata,
    });

    return NextResponse.json(briefing, { status: 201 });
  } catch (err) {
    console.error("[briefings] POST error:", err);
    return NextResponse.json(
      { error: "Failed to create briefing" },
      { status: 500 }
    );
  }
}
