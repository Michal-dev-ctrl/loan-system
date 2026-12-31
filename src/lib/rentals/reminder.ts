import { formatDisplayDate, formatHebrewDateShort } from "../formatDate";
import { normalizeIsraeliMobile } from "./phone";
import type { SavedRental } from "./types";

export function whatsappUrl(phone: string, text: string): string | null {
  const mobile = normalizeIsraeliMobile(phone);
  return mobile
    ? `https://wa.me/972${mobile.slice(1)}?text=${encodeURIComponent(text)}`
    : null;
}

export function todayInIsrael(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jerusalem",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function buildReturnReminder(
  rental: SavedRental,
  today = todayInIsrael(),
): string {
  const { returnDate } = rental.dates;
  const when = `ביום ${formatHebrewDateShort(returnDate)} (${formatDisplayDate(returnDate)})`;
  const isLate = returnDate < today;
  return [
    `שלום ${rental.personal.firstName},`,
    "תזכורת מגמ״ח אור לכלה שמחת ״יום טוב״:",
    isLate
      ? `הציוד שהושאל (הזמנה מס׳ ${rental.id}) היה אמור לחזור ${when}, ועדיין לא סומן אצלנו שחזר.`
      : `החזרת הציוד שהושאל (הזמנה מס׳ ${rental.id}) היא ${when}.`,
    isLate ? "נשמח לתאם את ההחזרה בהקדם: 02-5817999" : "לתיאום: 02-5817999",
    "תודה רבה!",
  ].join("\n");
}

export function returnReminderUrl(rental: SavedRental): string | null {
  const text = buildReturnReminder(rental);
  return (
    whatsappUrl(rental.personal.phone1, text) ||
    whatsappUrl(rental.personal.phone2, text)
  );
}
