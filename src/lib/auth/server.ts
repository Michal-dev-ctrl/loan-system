import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  MISSING_PASSWORD_MESSAGE,
  ORDER_COOKIE,
  STAFF_COOKIE,
  getAppPassword,
  isLoginRequired,
  verifyOrderToken,
  verifyStaffToken,
} from "./token";

export async function isStaff(): Promise<boolean> {
  if (!isLoginRequired()) return true;
  const store = await cookies();
  return verifyStaffToken(store.get(STAFF_COOKIE)?.value);
}

export async function canEditOrder(id: string): Promise<boolean> {
  const store = await cookies();
  return verifyOrderToken(id, store.get(ORDER_COOKIE)?.value);
}

export function unauthorized(): NextResponse {
  if (!getAppPassword()) {
    return NextResponse.json(
      { error: MISSING_PASSWORD_MESSAGE },
      { status: 503 },
    );
  }
  return NextResponse.json(
    { error: "צריך להיכנס עם סיסמה", loginRequired: true },
    { status: 401 },
  );
}

export function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}
