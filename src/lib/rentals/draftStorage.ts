/** הטיוטה נשמרת רק בלשונית הפתוחה, ונמחקת כשסוגרים אותה */
const DRAFT_KEY = "loan_rental_draft";

export function readStoredDraft<T extends object>(fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const parsed = JSON.parse(window.sessionStorage.getItem(DRAFT_KEY) || "");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? { ...fallback, ...parsed }
      : fallback;
  } catch {
    return fallback;
  }
}

export function writeStoredDraft(draft: object): void {
  try {
    window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // אחסון חסום בדפדפן – ממשיכים בלי שמירת טיוטה
  }
}

export function clearStoredDraft(): void {
  try {
    window.sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // אין מה לנקות
  }
}
