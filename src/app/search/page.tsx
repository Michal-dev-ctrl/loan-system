"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppHeader } from "../components/AppHeader";
import { formatDisplayDate, formatHebrewDateShort } from "../../lib/formatDate";
import {
  clearLocalRentals,
  deleteRentalApi,
  fetchRentals,
  LOCAL_STORAGE_KEY,
  migrateLocalRentals,
  readLocalRentals,
  updateRentalApi,
} from "../../lib/rentals/client";
import { returnReminderUrl } from "../../lib/rentals/reminder";
import { filterRentals } from "../../lib/rentals/search";
import type { SavedRental } from "../../lib/rentals/types";

export default function SearchPage() {
  const pathname = usePathname();
  const [searchText, setSearchText] = useState("");
  const [allRentals, setAllRentals] = useState<SavedRental[]>([]);
  const [results, setResults] = useState<SavedRental[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [localPending, setLocalPending] = useState<SavedRental[]>([]);
  const [migrating, setMigrating] = useState(false);
  const [needsBlobSetup, setNeedsBlobSetup] = useState(false);
  const [autoMigrateNote, setAutoMigrateNote] = useState<string | null>(null);
  const searchTextRef = useRef(searchText);
  searchTextRef.current = searchText;

  const applyFilter = useCallback((rentals: SavedRental[], termRaw: string) => {
    return filterRentals(rentals, termRaw);
  }, []);

  const loadFromServer = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchRentals();
      let rentals = data.rentals;
      const durable = Boolean(data.store?.durable) && !data.store?.needsBlobSetup;
      setNeedsBlobSetup(Boolean(data.store?.needsBlobSetup));

      // העברה אוטומטית של הזמנות ישנות מהדפדפן לשרת (בלי לשאול)
      const local = readLocalRentals();
      if (durable && local.length > 0) {
        setMigrating(true);
        try {
          const result = await migrateLocalRentals(local);
          clearLocalRentals();
          setLocalPending([]);
          const refreshed = await fetchRentals();
          rentals = refreshed.rentals;
          if (result.imported > 0) {
            setAutoMigrateNote(
              `הועברו אוטומטית ${result.imported} הזמנות ישנות לשרת` +
                (result.skipped ? ` (${result.skipped} כבר היו קיימות)` : ""),
            );
          } else {
            setAutoMigrateNote(null);
          }
        } catch {
          setLocalPending(local);
          setAutoMigrateNote(null);
        } finally {
          setMigrating(false);
        }
      } else if (!durable) {
        setLocalPending(local);
      } else {
        setLocalPending([]);
      }

      // תמיד מסננים לפי מה שכתוב עכשיו בתיבה (גם אם הקלידו בזמן הטעינה)
      const term = searchTextRef.current;
      setAllRentals(rentals);
      setResults(applyFilter(rentals, term));
    } catch (err) {
      setError(err instanceof Error ? err.message : "שגיאה בטעינת הזמנות");
      setAllRentals([]);
      setResults([]);
      setLocalPending(readLocalRentals());
    } finally {
      setLoading(false);
    }
  }, [applyFilter]);

  useEffect(() => {
    if (pathname === "/search") {
      void loadFromServer();
    }
  }, [pathname, loadFromServer]);

  useEffect(() => {
    if (!autoMigrateNote) return;
    const t = setTimeout(() => setAutoMigrateNote(null), 6000);
    return () => clearTimeout(t);
  }, [autoMigrateNote]);

  const handleSearchChange = (value: string) => {
    setSearchText(value);
    setResults(applyFilter(allRentals, value));
  };

  const runSearch = () => {
    // טעינה מחדש מהשרת ואז סינון — כדי לא להיתקע עם עותק ישן מהדפדפן
    void loadFromServer();
  };

  const handleDelete = async (rental: SavedRental) => {
    const fullName =
      `${rental.personal.firstName} ${rental.personal.lastName}`.trim();
    if (
      !confirm(
        `למחוק את ההזמנה של ${fullName} (מס׳ ${rental.id})? לא ניתן לשחזר.`,
      )
    ) {
      return;
    }
    try {
      await deleteRentalApi(rental.id);
      const next = allRentals.filter(
        (r) => String(r.id).trim() !== String(rental.id).trim(),
      );
      setAllRentals(next);
      setResults(applyFilter(next, searchText));
    } catch (err) {
      alert(err instanceof Error ? err.message : "מחיקה נכשלה");
    }
  };

  const handleDepositChange = async (
    rental: SavedRental,
    field: "receivedAt" | "returnedAt",
    checked: boolean,
  ) => {
    const now = new Date().toISOString();
    // ביטול "קיבלנו" מבטל גם "החזרנו"
    const depositStatus =
      field === "receivedAt"
        ? checked
          ? { receivedAt: now }
          : {}
        : {
            receivedAt: rental.depositStatus?.receivedAt ?? now,
            ...(checked ? { returnedAt: now } : {}),
          };
    try {
      const updated = await updateRentalApi(rental.id, { depositStatus });
      const next = allRentals.map((r) => (r.id === updated.id ? updated : r));
      setAllRentals(next);
      setResults(applyFilter(next, searchTextRef.current));
    } catch (err) {
      alert(err instanceof Error ? err.message : "עדכון הפיקדון נכשל");
    }
  };

  const handleMigrateLocal = async () => {
    if (localPending.length === 0) return;
    setMigrating(true);
    try {
      const result = await migrateLocalRentals(localPending);
      clearLocalRentals();
      setLocalPending([]);
      await loadFromServer();
      alert(
        `הועברו ${result.imported} הזמנות לשרת` +
          (result.skipped ? ` (דולגו ${result.skipped} שכבר קיימות)` : ""),
      );
    } catch (err) {
      alert(err instanceof Error ? err.message : "העברה נכשלה");
    } finally {
      setMigrating(false);
    }
  };

  const dismissLocal = () => {
    if (
      confirm(
        "להסתיר את ההתראה? הנתונים הישנים יישארו בדפדפן עד שתעבירי אותם או תמחקי את נתוני האתר.",
      )
    ) {
      setLocalPending([]);
    }
  };

  return (
    <div className="app-page text-foreground">
      <AppHeader />

      <main className="mx-auto flex max-w-3xl flex-col items-stretch px-4 py-8 sm:py-10">
        <div className="rounded-2xl border border-brand-soft/60 bg-white p-6 shadow-[0_4px_20px_rgba(200,90,108,0.08)]">
          <h1 className="text-2xl font-bold text-brand text-center">
            חיפוש והשבת ציוד
          </h1>
          <p className="mt-2 text-center text-sm text-brand-dark">
            חיפוש לפי שם, טלפון או מספר הזמנה · הנתונים נשמרים בשרת לכל המחשבים
          </p>
          <Link
            href="/rental/personal-details"
            className="mt-4 block w-full rounded-xl border-2 border-brand/50 bg-white py-3 text-center text-sm font-semibold text-brand-dark hover:bg-brand-soft"
          >
            + הזמנה חדשה
          </Link>

          {needsBlobSetup && (
            <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-right text-sm text-amber-950">
              <p className="font-semibold">לחיבור מלא בין מחשבים בענן</p>
              <p className="mt-1 text-xs leading-relaxed">
                כרגע השמירה עובדת במחשב הזה. כדי שכל המחשבים יראו את אותן הזמנות
                ב־Vercel: Storage → Create → Blob Store → Connect לפרויקט{" "}
                <span className="font-semibold">loan-system-gmach-or</span> → ואז
                Redeploy.
              </p>
            </div>
          )}

          {autoMigrateNote && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-right text-sm text-emerald-900">
              {autoMigrateNote}
            </div>
          )}

          {migrating && !autoMigrateNote && (
            <div className="mt-4 rounded-xl border border-brand-soft/60 bg-brand-soft/20 p-3 text-right text-sm text-brand-dark">
              מעביר הזמנות ישנות לשרת אוטומטית…
            </div>
          )}

          {localPending.length > 0 && needsBlobSetup && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-right text-sm text-amber-900">
              <p className="font-semibold">
                נמצאו {localPending.length} הזמנות ישנות במחשב הזה בלבד
              </p>
              <p className="mt-1 text-xs">
                אחרי חיבור Blob הן יועברו אוטומטית לשרת. בינתיים אפשר גם להעביר
                ידנית אם האחסון כבר מחובר.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleMigrateLocal}
                  disabled={migrating}
                  className="rounded-xl bg-brand px-3 py-2 text-xs font-semibold text-white hover:bg-brand-dark disabled:opacity-70"
                >
                  {migrating ? "מעביר…" : "העברה לשרת"}
                </button>
                <button
                  type="button"
                  onClick={dismissLocal}
                  className="rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-medium text-amber-900 hover:bg-amber-100"
                >
                  אחר כך
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (confirm("למחוק את הנתונים הישנים מהדפדפן בלבד?")) {
                      clearLocalRentals();
                      setLocalPending([]);
                    }
                  }}
                  className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-100"
                >
                  מחיקה מהדפדפן
                </button>
              </div>
              <p className="mt-2 text-[11px] text-amber-800/80">
                מפתח ישן בדפדפן: {LOCAL_STORAGE_KEY}
              </p>
            </div>
          )}

          {localPending.length > 0 && !needsBlobSetup && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-right text-sm text-amber-900">
              <p className="font-semibold">
                נמצאו {localPending.length} הזמנות ישנות שלא הועברו אוטומטית
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleMigrateLocal}
                  disabled={migrating}
                  className="rounded-xl bg-brand px-3 py-2 text-xs font-semibold text-white hover:bg-brand-dark disabled:opacity-70"
                >
                  {migrating ? "מעביר…" : "העברה לשרת"}
                </button>
              </div>
            </div>
          )}

          <div className="mt-8 space-y-4">
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                runSearch();
              }}
            >
              <label
                htmlFor="searchText"
                className="block text-sm font-medium text-right text-zinc-700"
              >
                חיפוש
              </label>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
                <input
                  id="searchText"
                  type="text"
                  inputMode="search"
                  enterKeyHint="search"
                  dir="ltr"
                  value={searchText}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-right text-foreground focus:border-brand focus:ring-2 focus:ring-brand/20"
                  placeholder="שם / טלפון / מספר הזמנה"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="shrink-0 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-[0_2px_6px_rgba(200,90,108,0.3)] hover:bg-brand-dark disabled:opacity-70"
                >
                  {loading ? "מחפש…" : "חפש"}
                </button>
              </div>
              <p className="text-xs text-zinc-500 text-right">
                חיפוש לפי שם, טלפון (גם עם מקפים) או מספר הזמנה
              </p>
            </form>

            <div className="rounded-xl border border-brand-soft/60 bg-brand-soft/20 px-4 py-4 text-sm text-right">
              {loading ? (
                <p className="text-zinc-500">טוען הזמנות מהשרת…</p>
              ) : error ? (
                <div className="space-y-2">
                  <p className="text-red-600">{error}</p>
                  <button
                    type="button"
                    onClick={() => void loadFromServer()}
                    className="rounded-lg bg-white px-3 py-1.5 text-xs font-medium border border-zinc-200"
                  >
                    נסי שוב
                  </button>
                </div>
              ) : results.length === 0 ? (
                <div className="space-y-1">
                  <p className="font-medium text-zinc-700">
                    {allRentals.length === 0
                      ? "אין עדיין הזמנות שמורות בשרת."
                      : "לא נמצאו הזמנות תואמות"}
                  </p>
                  {allRentals.length > 0 && searchText.trim() && (
                    <p className="text-xs text-zinc-500">
                      חיפשת: {searchText.trim()} · סה״כ הזמנות בשרת:{" "}
                      {allRentals.length}
                    </p>
                  )}
                </div>
              ) : (
                <>
                  <p className="mb-3 text-xs font-medium text-brand-dark">
                    {searchText.trim()
                      ? `נמצאו ${results.length} תוצאות עבור "${searchText.trim()}"`
                      : `כל ההזמנות (${results.length})`}
                  </p>
                <ul className="space-y-3">
                  {results.map((rental) => {
                    const fullName =
                      `${rental.personal?.firstName ?? ""} ${rental.personal?.lastName ?? ""}`.trim() ||
                      "ללא שם";
                    const isCompleted = rental.returnCompleted === true;
                    const reminderUrl = isCompleted
                      ? null
                      : returnReminderUrl(rental);
                    const depositReceived = !!rental.depositStatus?.receivedAt;
                    const depositReturned = !!rental.depositStatus?.returnedAt;
                    return (
                      <li
                        key={rental.id}
                        className={`rounded-xl p-3 shadow-sm border ${
                          isCompleted
                            ? "border-emerald-400 bg-emerald-50"
                            : "border-brand-soft/80 bg-white"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-sm flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <div className="font-semibold text-zinc-800">
                                {fullName}
                              </div>
                              {isCompleted && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-semibold text-white">
                                  <span className="text-xs" aria-hidden>
                                    ✓
                                  </span>
                                  הוחזר
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-zinc-600" dir="ltr">
                              טלפון: {rental.personal?.phone1 || "—"}
                              {rental.personal?.phone2
                                ? ` · ${rental.personal.phone2}`
                                : ""}
                            </div>
                            <div className="text-xs text-zinc-600">
                              מספר הזמנה: {rental.id}
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-1 text-xs flex-shrink-0">
                            <div className="text-zinc-600">
                              לקיחה: {formatDisplayDate(rental.dates.pickupDate)}
                              {rental.dates.pickupDate && (
                                <span className="text-zinc-500">
                                  {" "}
                                  {formatHebrewDateShort(
                                    rental.dates.pickupDate,
                                  )}
                                </span>
                              )}
                              {" | "}
                              החזרה:{" "}
                              {formatDisplayDate(rental.dates.returnDate)}
                              {rental.dates.returnDate && (
                                <span className="text-zinc-500">
                                  {" "}
                                  {formatHebrewDateShort(
                                    rental.dates.returnDate,
                                  )}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <Link
                                href={`/return/${encodeURIComponent(rental.id)}`}
                                className="mt-1 rounded-xl bg-brand px-3 py-2 text-xs font-semibold text-white shadow-[0_2px_6px_rgba(200,90,108,0.3)] hover:bg-brand-dark"
                              >
                                פתיחת החזרה ובדיקת ציוד
                              </Link>
                              <button
                                type="button"
                                onClick={() => void handleDelete(rental)}
                                className="flex h-9 w-9 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 hover:border-red-300"
                                title="מחיקת ההזמנה"
                                aria-label="מחיקת ההזמנה"
                              >
                                <svg
                                  xmlns="http://www.w3.org/2000/svg"
                                  width="18"
                                  height="18"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  aria-hidden
                                >
                                  <polyline points="3 6 5 6 21 6" />
                                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                  <line x1="10" y1="11" x2="10" y2="17" />
                                  <line x1="14" y1="11" x2="14" y2="17" />
                                </svg>
                              </button>
                            </div>
                          </div>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200/70 pt-2 text-xs">
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-zinc-700">
                            <span className="font-medium">
                              פיקדון{" "}
                              {rental.deposit?.option === "cash"
                                ? "מזומן"
                                : "צ׳ק"}
                              :
                            </span>
                            <label className="flex cursor-pointer items-center gap-1.5 py-1">
                              <input
                                type="checkbox"
                                className="h-5 w-5 accent-emerald-600"
                                checked={depositReceived}
                                onChange={(e) =>
                                  void handleDepositChange(
                                    rental,
                                    "receivedAt",
                                    e.target.checked,
                                  )
                                }
                              />
                              קיבלנו
                            </label>
                            <label
                              className={`flex items-center gap-1.5 py-1 ${depositReceived ? "cursor-pointer" : "opacity-40"}`}
                            >
                              <input
                                type="checkbox"
                                className="h-5 w-5 accent-emerald-600"
                                checked={depositReturned}
                                disabled={!depositReceived}
                                onChange={(e) =>
                                  void handleDepositChange(
                                    rental,
                                    "returnedAt",
                                    e.target.checked,
                                  )
                                }
                              />
                              החזרנו ללקוחה
                            </label>
                          </div>
                          {!isCompleted && (
                            <div className="flex items-center gap-2">
                              <Link
                                href={`/edit/${encodeURIComponent(rental.id)}`}
                                className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50"
                              >
                                עריכה
                              </Link>
                              {reminderUrl && (
                                <a
                                  href={reminderUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 font-medium text-emerald-800 hover:bg-emerald-100"
                                >
                                  תזכורת ב־WhatsApp
                                </a>
                              )}
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
                </>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
