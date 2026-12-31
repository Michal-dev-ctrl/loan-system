"use client";

import { useEffect } from "react";
import { clearStoredDraft } from "../../lib/rentals/draftStorage";

/** בעמוד הראשי מתחילים מחדש, כדי שפרטי הלקוחה הקודמת לא יופיעו בהזמנה הבאה */
export function ClearRentalDraft() {
  useEffect(() => {
    clearStoredDraft();
  }, []);
  return null;
}
