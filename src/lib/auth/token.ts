import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/** כניסת צוות: סיסמה אחת משותפת שמוגדרת ב־Vercel במשתנה APP_PASSWORD */
export const STAFF_COOKIE = "loan_staff";
/** מאפשר למי שיצר הזמנה להמשיך לעדכן ולשלוח קבלה רק עבורה, בלי כניסת צוות */
export const ORDER_COOKIE = "loan_order";

export const STAFF_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
export const ORDER_MAX_AGE_SECONDS = 60 * 60 * 6;

export const MISSING_PASSWORD_MESSAGE =
  "עדיין לא הוגדרה סיסמה למערכת. ב־Vercel: Settings → Environment Variables → הוסיפי APP_PASSWORD, ואז Redeploy.";

/** כבוי לבקשת הגמ״ח. להפעלה מחדש: REQUIRE_STAFF_LOGIN=true ב־Vercel ואז Redeploy */
export function isLoginRequired(): boolean {
  return process.env.REQUIRE_STAFF_LOGIN?.trim().toLowerCase() === "true";
}

export function getAppPassword(): string | null {
  return process.env.APP_PASSWORD?.trim() || null;
}

function sign(payload: string, password: string): string {
  return createHmac("sha256", password).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function isCorrectPassword(input: unknown): boolean {
  const password = getAppPassword();
  if (!password || typeof input !== "string") return false;
  return safeEqual(input.trim(), password);
}

function createToken(
  scope: string,
  maxAgeSeconds: number,
  now: number,
): string | null {
  const password = getAppPassword();
  if (!password) return null;
  const expires = String(now + maxAgeSeconds * 1000);
  return `${expires}.${sign(`${scope}|${expires}`, password)}`;
}

function verifyToken(
  scope: string,
  token: string | undefined,
  now: number,
): boolean {
  const password = getAppPassword();
  if (!password || !token) return false;
  const [expires, signature, ...rest] = token.split(".");
  if (!expires || !signature || rest.length > 0) return false;
  if (!(Number(expires) > now)) return false;
  return safeEqual(signature, sign(`${scope}|${expires}`, password));
}

export function createStaffToken(now = Date.now()): string | null {
  return createToken("staff", STAFF_MAX_AGE_SECONDS, now);
}

export function verifyStaffToken(
  token: string | undefined,
  now = Date.now(),
): boolean {
  return verifyToken("staff", token, now);
}

export function createOrderToken(id: string, now = Date.now()): string | null {
  return createToken(`order:${id}`, ORDER_MAX_AGE_SECONDS, now);
}

export function verifyOrderToken(
  id: string,
  token: string | undefined,
  now = Date.now(),
): boolean {
  return verifyToken(`order:${id}`, token, now);
}

/** רק נתיב פנימי באתר – לא מאפשר הפניה לאתר אחר אחרי הכניסה */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !/^\/(?![/\\])/.test(next) || /[\\\s]/.test(next)) {
    return "/search";
  }
  return next;
}
