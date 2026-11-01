import { NextResponse } from "next/server";
import { getSession } from "@/lib/api/auth-guard";
import { destroySession } from "@/lib/auth";

const SESSION_COOKIE = "altoguarda_session";

export async function POST() {
  try {
    const session = await getSession();
    if (session) {
      await destroySession(session.sessionId);
    }

    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });

    return res;
  } catch (err) {
    console.error("Logout error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
