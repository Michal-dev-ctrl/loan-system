"use client";

import { useEffect, useState } from "react";
import { AppHeader } from "../components/AppHeader";
import { formatDisplayDate } from "../../lib/formatDate";
import { readLocalRentals } from "../../lib/rentals/client";
import type { SavedRental } from "../../lib/rentals/types";

/** מציג רק מה ששמור בדפדפן הזה, לבדיקה לפני סגירת כתובות ישנות. לא פונה לשרת. */
export default function OldOrdersPage() {
  const [rentals, setRentals] = useState<SavedRental[] | null>(null);

  useEffect(() => {
    setRentals(readLocalRentals());
  }, []);

  const download = () => {
    const blob = new Blob([JSON.stringify(rentals, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "old-orders.json";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="app-page text-foreground">
      <AppHeader />
      <main className="mx-auto max-w-lg px-4 py-10">
        <div className="rounded-2xl border border-brand-soft/60 bg-white p-6 text-center">
          <h1 className="text-xl font-bold text-brand">
            הזמנות ששמורות רק בדפדפן הזה
          </h1>
          {rentals === null ? null : rentals.length === 0 ? (
            <p className="mt-6 text-lg font-semibold text-emerald-700">
              ✓ אין כאן הזמנות
            </p>
          ) : (
            <>
              <p className="mt-6 text-lg font-semibold text-red-700">
                נמצאו {rentals.length} הזמנות. אל תמחקי את הכתובת הזו.
              </p>
              <ul className="mt-4 space-y-1 text-right text-sm text-zinc-700">
                {rentals.map((r, i) => (
                  <li key={`${r.id}-${i}`}>
                    {r.personal?.firstName} {r.personal?.lastName} · הזמנה {r.id}{" "}
                    · {formatDisplayDate(r.dates?.pickupDate || "")}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={download}
                className="mt-6 w-full rounded-xl bg-brand py-3 font-semibold text-white hover:bg-brand-dark"
              >
                שמירת ההזמנות לקובץ
              </button>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
