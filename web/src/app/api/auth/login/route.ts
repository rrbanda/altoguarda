import { NextRequest, NextResponse } from "next/server";
import { verifyPassphrase, createSession } from "@/lib/auth";

const SESSION_COOKIE = "altoguarda_session";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { passphrase } = body;

    if (!passphrase || typeof passphrase !== "string") {
      return NextResponse.json(
        { error: "Passphrase is required" },
        { status: 400 }
      );
    }

    const valid = await verifyPassphrase(passphrase);
    if (!valid) {
      return NextResponse.json(
        { error: "Invalid passphrase" },
        { status: 401 }
      );
    }

    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? undefined;
    const ua = req.headers.get("user-agent") ?? undefined;
    const { sessionId, expiresAt } = await createSession(ip, ua);

    const res = NextResponse.json({
      ok: true,
      expiresAt: expiresAt.toISOString(),
    });

    res.cookies.set(SESSION_COOKIE, sessionId, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      expires: expiresAt,
    });

    return res;
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
