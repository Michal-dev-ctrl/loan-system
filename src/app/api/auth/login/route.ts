import { NextResponse } from "next/server";
import { cookieOptions, unauthorized } from "../../../../lib/auth/server";
import {
  STAFF_COOKIE,
  STAFF_MAX_AGE_SECONDS,
  createStaffToken,
  getAppPassword,
  isCorrectPassword,
} from "../../../../lib/auth/token";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!getAppPassword()) return unauthorized();

  const body = (await request.json().catch(() => null)) as {
    password?: unknown;
  } | null;

  if (!isCorrectPassword(body?.password)) {
    // מאט ניחוש סיסמאות
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return NextResponse.json({ error: "הסיסמה שגויה" }, { status: 401 });
  }

  const response = NextResponse.json({ success: true });
  response.cookies.set(
    STAFF_COOKIE,
    createStaffToken()!,
    cookieOptions(STAFF_MAX_AGE_SECONDS),
  );
  return response;
}
