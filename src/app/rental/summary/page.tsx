"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useRentalDraft } from "../RentalContext";
import { catalog } from "../items/catalog";
import { AppHeader } from "../../components/AppHeader";
import { formatDisplayDate, formatHebrewDateShort } from "../../../lib/formatDate";
import { createRentalApi, updateRentalApi } from "../../../lib/rentals/client";
import type { SavedRental } from "../../../lib/rentals/types";
import { normalizeIsraeliMobile } from "../../../lib/rentals/phone";
import { buildReceiptContent } from "../../../lib/email/buildReceipt";

export default function SummaryPage() {
  const router = useRouter();
  const { draft, updateSummary, resetDraft } = useRentalDraft();
  const { savedId, notes, extraChargeAmount } = draft;
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isFinishing, setIsFinishing] = useState(false);
  const [finishFailed, setFinishFailed] = useState(false);

  const donation = draft.deposit.donationAmount;
  const depositAmount = draft.deposit.depositAmount;
  const purchaseTotal = useMemo(
    () =>
      catalog
        .filter((i) => i.category === "purchase")
        .reduce((sum, item) => {
          const qty = draft.items[item.id] || 0;
          return sum + qty * item.price;
        }, 0),
    [draft.items]
  );

  const { rentalTotal, effectiveRentalTotal, chuppahCoveredByDonation } = useMemo(() => {
    // פריטי השכרה בתשלום (כרגע מזוודת חופה בלבד)
    const paidRentalItems = catalog.filter(
      (i) => i.category !== "purchase" && i.price > 0,
    );

    const baseRental = paidRentalItems.reduce((sum, item) => {
      const qty = draft.items[item.id] || 0;
      return sum + qty * item.price;
    }, 0);

    const chuppahItem = catalog.find((i) => i.id === "extra-chuppah-kit");
    const chuppahPrice = chuppahItem?.price ?? 0;
    const chuppahQty = draft.items["extra-chuppah-kit"] || 0;
    const chuppahTotal = chuppahQty * chuppahPrice;

    // האם קיימים פריטי השכרה נוספים בכלל (גם אם מחירם 0), חוץ ממזוודת חופה
    const anyOtherRentalItems = catalog.some((item) => {
      if (item.id === "extra-chuppah-kit") return false;
      if (item.category === "purchase") return false;
      const qty = draft.items[item.id] || 0;
      return qty > 0;
    });

    // הכלל: רק אם לוקחים *רק* מזוודת חופה (בלי שום אביזר השכרה נוסף כלל)
    // והתרומה מכסה – לא גובים 60 ש"ח נוספים עבור המזוודה
    const chuppahOnlyRental = chuppahTotal > 0 && !anyOtherRentalItems;
    const coveredByDonation =
      chuppahOnlyRental && draft.deposit.donationAmount >= chuppahPrice;

    return {
      rentalTotal: baseRental,
      effectiveRentalTotal: coveredByDonation ? 0 : baseRental,
      chuppahCoveredByDonation: coveredByDonation,
    };
  }, [draft.items, draft.deposit.donationAmount]);

  const totalToPayNow =
    donation +
    purchaseTotal +
    effectiveRentalTotal +
    (draft.deposit.option === "cash" ? depositAmount : 0) +
    (extraChargeAmount > 0 ? extraChargeAmount : 0);

  const fullName = `${draft.personal.firstName} ${draft.personal.lastName}`.trim();

  useEffect(() => {
    // אחרי סיום הזמנה לא מפנים חזרה לפרטים אישיים
    if (isFinishing) return;
    if (!draft.personal.firstName || !draft.personal.lastName) {
      router.replace("/rental/personal-details");
    }
  }, [draft.personal.firstName, draft.personal.lastName, router, isFinishing]);

  const buildRentalPayload = () => ({
    personal: draft.personal,
    deposit: draft.deposit,
    dates: draft.dates,
    items: draft.items,
    totals: {
      donation,
      depositAmount,
      purchaseTotal,
      rentalTotal: effectiveRentalTotal,
      totalToPayNow,
    },
    notes: notes.trim() || undefined,
    extraChargeAmount: extraChargeAmount > 0 ? extraChargeAmount : undefined,
  });

  const saveRental = async (): Promise<SavedRental | null> => {
    setSaveError(null);
    setIsSaving(true);
    try {
      const payload = buildRentalPayload();
      const rental = savedId
        ? await updateRentalApi(savedId, payload)
        : await createRentalApi(payload);
      updateSummary({ savedId: rental.id });
      return rental;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "שמירת ההזמנה נכשלה";
      setSaveError(message);
      alert(message);
      return null;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveAndPrint = async () => {
    const rental = await saveRental();
    if (!rental) return;
    setTimeout(() => {
      if (typeof window !== "undefined") {
        window.print();
      }
    }, 200);
  };

  const sendReceiptEmail = async (rental: SavedRental): Promise<{
    ok: boolean;
    error?: string;
  }> => {
    try {
      const res = await fetch("/api/send-receipt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rentalId: rental.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        return { ok: true };
      }
      return { ok: false, error: data?.error || "שליחת המייל נכשלה" };
    } catch {
      return { ok: false, error: "שגיאה בשליחת המייל" };
    }
  };

  const handleWhatsApp = async () => {
    const phone = normalizeIsraeliMobile(draft.personal.phone1);
    if (!phone) {
      alert("מספר הטלפון של הלקוחה לא תקין. אפשר לתקן אותו בפרטים האישיים.");
      return;
    }
    const rental = await saveRental();
    if (!rental) return;
    const text = encodeURIComponent(buildReceiptContent(rental, catalog).text);
    window.open(`https://wa.me/972${phone.slice(1)}?text=${text}`, "_blank");
  };

  const handleFinish = async () => {
    const rental = await saveRental();
    if (!rental) return;

    // תמיד שולחים קבלה למייל ברירת המחדל בסיום הזמנה
    setIsSendingEmail(true);
    const result = await sendReceiptEmail(rental);
    setIsSendingEmail(false);
    if (!result.ok) {
      alert(
        (result.error || "שליחת הקבלה למייל נכשלה") +
          "\n\nההזמנה עצמה נשמרה, אבל הקבלה לא נשלחה. אפשר לנסות שוב, או לשלוח אותה ב־WhatsApp.",
      );
      // נשארים בעמוד, כדי שלא יוצג "הקבלה נשלחה" כשהיא לא נשלחה
      setFinishFailed(true);
      return;
    }

    goToConfirmation(rental, true);
  };

  const handleFinishWithoutEmail = async () => {
    const rental = await saveRental();
    if (rental) goToConfirmation(rental, false);
  };

  const goToConfirmation = (rental: SavedRental, receiptSent: boolean) => {
    // מונע redirect לפרטים אישיים בגלל איפוס הטיוטה
    setIsFinishing(true);
    resetDraft();
    const id = encodeURIComponent(String(rental.id));
    window.location.assign(
      `/rental/confirmation?id=${id}${receiptSent ? "&sent=1" : ""}`,
    );
  };

  const busy = isSaving || isSendingEmail;

  const rentalItemsForDisplay = catalog.filter(
    (item) => (draft.items[item.id] || 0) > 0
  );

  return (
    <div className="app-page text-foreground">
      <div className="print:hidden">
        <AppHeader backHref="/rental/items" backLabel="לבחירת ציוד" rightSlot="סיכום הזמנה" />
      </div>

      <main className="mx-auto flex max-w-3xl flex-col items-stretch px-4 py-8">
        <div className="rounded-2xl border border-brand-soft/60 bg-white p-6 shadow-[0_4px_20px_rgba(200,90,108,0.08)] print-receipt">
          <div className="flex justify-center mb-4 print:mb-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/logo.webp?v=2"
              alt="גמ״ח אור לכלה שמחת יום טוב"
              className="h-20 w-auto object-contain print:h-14 print:max-w-[200px]"
            />
          </div>
          <h1 className="text-2xl font-bold text-brand-green text-center">
            {"גמ\"ח אור לכלה שמחת ״יום טוב״"}
          </h1>
          <p className="mt-1 text-lg font-semibold text-zinc-700 text-center">
            סיכום הזמנה וקבלה
          </p>

          {savedId && (
            <p className="mt-4 text-center text-sm font-medium text-brand-dark">
              ההשכרה נשמרה בהצלחה בשרת. מספר הזמנה:{" "}
              <span className="font-semibold">{savedId}</span>
            </p>
          )}
          {saveError && (
            <p className="mt-2 text-center text-sm font-medium text-red-600">
              {saveError}
            </p>
          )}

          <section className="mt-6 rounded-xl border border-brand-soft/60 bg-brand-soft/20 p-4 text-sm">
            <h2 className="mb-2 text-base font-semibold text-brand text-right">
              פרטי לקוח
            </h2>
          <div className="grid gap-1 text-right">
            <div>
              <span className="font-medium">שם: </span>
              {fullName}
            </div>
            <div>
              <span className="font-medium">טלפון 1: </span>
              {draft.personal.phone1}
            </div>
            <div>
              <span className="font-medium">טלפון 2: </span>
              {draft.personal.phone2}
            </div>
            <div>
              <span className="font-medium">מס&apos; הזמנה: </span>
              {savedId ?? "יופיע לאחר שמירה"}
            </div>
          </div>
        </section>

        <section className="mt-4 rounded-xl border border-zinc-200 bg-white p-4 text-sm">
          <h2 className="mb-2 text-base font-semibold text-brand text-right">
            פיקדון ותרומה
          </h2>
          <div className="grid gap-1 text-right">
            <div>
              <span className="font-medium">סוג פיקדון: </span>
              {draft.deposit.option === "cheque"
                ? "צ'ק פיקדון + תרומה"
                : "פיקדון מזומן + תרומה"}
            </div>
            {draft.deposit.option === "cheque" && (
              <>
                {draft.deposit.chequeName && (
                  <div>
                    <span className="font-medium">ע&quot;ש הצ&apos;ק: </span>
                    {draft.deposit.chequeName}
                  </div>
                )}
              </>
            )}
            <div>
              <span className="font-medium">פיקדון: </span>
              {draft.deposit.option === "cash"
                ? `${depositAmount} ₪ (מזומן)`
                : "צ'ק פיקדון"}
            </div>
            <div>
              <span className="font-medium">תרומה: </span>
              {donation} ₪
            </div>
          </div>
        </section>

        <section className="mt-4 rounded-xl border border-brand-soft/60 bg-brand-soft/20 p-4 text-sm">
          <h2 className="mb-2 text-base font-semibold text-brand text-right">
            תאריכים
          </h2>
          <div className="grid gap-1 text-right">
            <div>
              <span className="font-medium">תאריך לקיחה: </span>
              {formatDisplayDate(draft.dates.pickupDate)}
              {draft.dates.pickupDate && (
                <span className="text-zinc-500 text-xs mr-1"> {formatHebrewDateShort(draft.dates.pickupDate)}</span>
              )}
            </div>
            <div>
              <span className="font-medium">תאריך החזרה: </span>
              {formatDisplayDate(draft.dates.returnDate)}
              {draft.dates.returnDate && (
                <span className="text-zinc-500 text-xs mr-1"> {formatHebrewDateShort(draft.dates.returnDate)}</span>
              )}
            </div>
          </div>
        </section>

        <section className="mt-4 rounded-xl border border-brand-soft/60 bg-brand-soft/20 p-4 text-sm">
          <h2 className="mb-2 text-base font-semibold text-brand text-right">
            ציוד שהוזמן
          </h2>
          {rentalItemsForDisplay.length === 0 ? (
            <p className="text-zinc-500 text-right">
              לא נבחר ציוד. ניתן עדיין להשלים הזמנה רק עם פיקדון ותרומה.
            </p>
          ) : (
            <table className="mt-1 w-full text-right text-xs">
              <thead>
                <tr className="border-b border-zinc-200">
                  <th className="py-1 font-medium">פריט</th>
                  <th className="py-1 font-medium">כמות</th>
                  <th className="py-1 font-medium">סוג</th>
                  <th className="py-1 font-medium">סכום לתשלום</th>
                </tr>
              </thead>
              <tbody>
                {rentalItemsForDisplay.map((item) => {
                  const qty = draft.items[item.id] || 0;
                  const isPurchase = item.category === "purchase";
                  const lineTotal = isPurchase ? qty * item.price : null;
                  return (
                    <tr key={item.id} className="border-b border-zinc-50">
                      <td className="py-1">{item.name}</td>
                      <td className="py-1 font-semibold">{qty}</td>
                      <td className="py-1">
                        {isPurchase ? "רכישה" : "השכרה"}
                      </td>
                      <td className="py-1 font-medium">
                        {lineTotal !== null
                          ? `${lineTotal} ₪ = ${qty} × ${item.price}`
                          : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>

        <section className="mt-4 rounded-xl border border-zinc-200 bg-white p-4 text-sm">
          <h2 className="mb-2 text-base font-semibold text-brand text-right">
            פרטים נוספים / ציוד אחר (אופציונלי)
          </h2>
          <div className="space-y-2">
            <textarea
              value={notes}
              onChange={(e) => updateSummary({ notes: e.target.value })}
              rows={3}
              className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-right resize-none"
              placeholder=""
            />
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <label className="text-xs text-zinc-700 text-right font-medium">
                סכום נוסף לתשלום עבור ציוד אחר (אופציונלי, ₪)
              </label>
              <input
                type="number"
                min={0}
                value={extraChargeAmount || ""}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  updateSummary({
                    extraChargeAmount: Number.isNaN(val) ? 0 : Math.max(0, val),
                  });
                }}
                className="w-full sm:w-40 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-left font-semibold"
                placeholder="לדוגמה: 50"
              />
            </div>
          </div>
        </section>

        <section className="mt-4 rounded-xl border border-brand-soft/60 bg-brand-soft/20 p-4 text-sm">
          <h2 className="mb-2 text-base font-semibold text-brand text-right">
            סכומים
          </h2>
          <div className="grid gap-1 text-right">
            <div>
              <span className="font-medium">תרומה: </span>
              {donation} ₪
            </div>
            {draft.deposit.option === "cash" && (
              <div>
                <span className="font-medium">פיקדון מזומן: </span>
                {depositAmount} ₪
              </div>
            )}
            <div>
              <span className="font-medium">סכום רכישת מוצרים: </span>
              {purchaseTotal} ₪
            </div>
            {rentalTotal > 0 && !chuppahCoveredByDonation && (
              <div>
                <span className="font-medium">השכרת ציוד (מזוודת חופה וכו׳): </span>
                {rentalTotal} ₪
              </div>
            )}
            {chuppahCoveredByDonation && (
              <div>
                <span className="font-medium">השכרת מזוודת חופה: </span>
                60 ₪ (מכוסה על ידי התרומה)
              </div>
            )}
            {extraChargeAmount > 0 && (
              <div>
                <span className="font-medium">חיוב נוסף (אחר): </span>
                {extraChargeAmount} ₪
              </div>
            )}
            <div className="mt-1 border-t border-dashed border-zinc-300 pt-1 font-semibold">
              סה&quot;כ לתשלום עכשיו: {totalToPayNow} ₪
            </div>
          </div>
        </section>

        <section className="mt-8 print:hidden">
          <button
            type="button"
            onClick={handleFinish}
            disabled={busy}
            className="w-full rounded-xl bg-brand py-4 text-center text-lg font-bold text-white shadow-[0_2px_12px_rgba(200,90,108,0.35)] hover:bg-brand-dark transition-colors disabled:opacity-70"
          >
            {busy ? "שומר…" : "סיום ושמירת ההזמנה"}
          </button>
          <p className="mt-2 text-center text-xs text-zinc-500">
            ההזמנה תישמר וקבלה תישלח למייל הגמ״ח
          </p>
          {finishFailed && (
            <button
              type="button"
              onClick={handleFinishWithoutEmail}
              disabled={busy}
              className="mt-3 w-full rounded-xl border border-zinc-300 bg-white py-3 text-center text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-70"
            >
              סיום בלי לשלוח מייל
            </button>
          )}

          <div className="mt-6 border-t border-zinc-200 pt-4">
            <p className="text-center text-xs font-medium text-zinc-500">
              לא חובה, לפני הסיום:
            </p>
            <div className="mt-3 flex gap-3">
              <button
                type="button"
                onClick={handleSaveAndPrint}
                disabled={busy}
                className="flex-1 rounded-xl border border-zinc-200 bg-white py-3 text-center text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-70"
              >
                הדפסה
              </button>
              <button
                type="button"
                onClick={handleWhatsApp}
                disabled={busy}
                className="flex-1 rounded-xl border border-zinc-200 bg-white py-3 text-center text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-70"
              >
                קבלה ללקוחה ב־WhatsApp
              </button>
            </div>
          </div>
        </section>
        </div>
      </main>
    </div>
  );
}

