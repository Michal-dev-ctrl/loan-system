import { NextResponse } from "next/server";
import { cookieOptions } from "../../../../lib/auth/server";
import { STAFF_COOKIE } from "../../../../lib/auth/token";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const response = NextResponse.json({ success: true });
  response.cookies.set(STAFF_COOKIE, "", cookieOptions(0));
  return response;
}
