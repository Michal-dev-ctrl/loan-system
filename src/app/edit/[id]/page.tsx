"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AppHeader } from "../../components/AppHeader";
import { catalog, getCategoryLabel } from "../../rental/items/catalog";
import type { ItemCategory } from "../../rental/items/catalog";
import { formatHebrewDateShort } from "../../../lib/formatDate";
import { fetchRental, updateRentalApi } from "../../../lib/rentals/client";
import { maxQuantity } from "../../../lib/rentals/limits";
import { isValidIsraeliMobile } from "../../../lib/rentals/phone";
import { calculateTotals } from "../../../lib/rentals/totals";
import type { SavedRental } from "../../../lib/rentals/types";

const CATEGORIES: ItemCategory[] = ["basic", "fun", "extra", "purchase"];

const inputClass =
  "mt-1 w-full rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-right text-foreground focus:border-brand focus:ring-2 focus:ring-brand/20";
const sectionClass = "mt-6 border-t border-zinc-200 pt-5";
const headingClass = "mb-3 text-base font-semibold text-brand text-right";

export default function EditRentalPage() {
  const params = useParams();
  const rentalId = params?.id ? decodeURIComponent(String(params.id)) : "";
  const [original, setOriginal] = useState<SavedRental | null>(null);
  const [form, setForm] = useState<SavedRental | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [sendReceipt, setSendReceipt] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetchRental(rentalId)
      .then((found) => {
        if (cancelled) return;
        setOriginal(found);
        setForm(found);
      })
      .catch(() => {
        if (!cancelled) setError("טעינת ההזמנה נכשלה. רענני את הדף.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [rentalId]);

  const totals = useMemo(() => (form ? calculateTotals(form) : null), [form]);

  if (!form || !original || !totals || original.returnCompleted) {
    return (
      <div className="app-page text-foreground">
        <AppHeader backHref="/search" backLabel="לחיפוש" />
        <main className="mx-auto max-w-xl px-4 py-10">
          <div className="rounded-2xl border border-brand-soft/60 bg-white p-6 text-center text-sm text-zinc-700">
            {loading
              ? "טוען הזמנה…"
              : original?.returnCompleted
                ? "הציוד בהזמנה הזו כבר הוחזר, ולכן אי אפשר לערוך אותה."
                : error || "ההזמנה לא נמצאה."}
          </div>
        </main>
      </div>
    );
  }

  const update = (patch: Partial<SavedRental>) =>
    setForm((prev) => (prev ? { ...prev, ...patch } : prev));
  const updatePersonal = (patch: Partial<SavedRental["personal"]>) =>
    update({ personal: { ...form.personal, ...patch } });

  const setQuantity = (id: string, value: number) => {
    const max = maxQuantity(id, form.items);
    const quantity = Math.min(max, Math.max(0, Math.floor(value) || 0));
    update({ items: { ...form.items, [id]: quantity } });
  };

  const difference = totals.totalToPayNow - original.totals.totalToPayNow;

  const validate = (): string | null => {
    if (!form.personal.firstName.trim() || !form.personal.lastName.trim()) {
      return "צריך למלא שם פרטי ושם משפחה.";
    }
    if (
      !isValidIsraeliMobile(form.personal.phone1) ||
      !isValidIsraeliMobile(form.personal.phone2)
    ) {
      return "צריך שני מספרי נייד תקינים.";
    }
    if (!form.dates.pickupDate || !form.dates.returnDate) {
      return "צריך לבחור תאריך לקיחה ותאריך החזרה.";
    }
    if (form.dates.pickupDate > form.dates.returnDate) {
      return "תאריך ההחזרה מוקדם מתאריך הלקיחה.";
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = validate();
    setError(problem);
    if (problem) return;

    setSaving(true);
    try {
      await updateRentalApi(original.id, {
        personal: form.personal,
        deposit: form.deposit,
        dates: form.dates,
        items: form.items,
        totals: {
          donation: totals.donation,
          depositAmount: totals.depositAmount,
          purchaseTotal: totals.purchaseTotal,
          rentalTotal: totals.rentalTotal,
          totalToPayNow: totals.totalToPayNow,
        },
        notes: form.notes?.trim() || "",
        extraChargeAmount: form.extraChargeAmount || 0,
      });
      if (sendReceipt) {
        const res = await fetch("/api/send-receipt", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rentalId: original.id }),
        }).catch(() => null);
        if (!res?.ok) {
          alert("השינויים נשמרו, אבל הקבלה המעודכנת לא נשלחה במייל.");
        }
      }
      window.location.assign("/search");
    } catch (err) {
      setError(err instanceof Error ? err.message : "שמירת השינויים נכשלה.");
      setSaving(false);
    }
  };

  const personalFields = [
    ["firstName", "שם פרטי", "text"],
    ["lastName", "שם משפחה", "text"],
    ["phone1", "טלפון נייד 1", "tel"],
    ["phone2", "טלפון נייד 2", "tel"],
  ] as const;
  const dateFields = [
    ["pickupDate", "תאריך לקיחה"],
    ["returnDate", "תאריך החזרה"],
  ] as const;

  return (
    <div className="app-page text-foreground">
      <AppHeader backHref="/search" backLabel="לחיפוש" />
      <main className="mx-auto max-w-2xl px-4 py-8">
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-brand-soft/60 bg-white p-6 shadow-[0_4px_20px_rgba(200,90,108,0.08)]"
        >
          <h1 className="text-2xl font-bold text-brand text-center">
            עריכת הזמנה מס׳ {original.id}
          </h1>

          <section className={sectionClass}>
            <h2 className={headingClass}>פרטי לקוח</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {personalFields.map(([key, label, type]) => (
                <label key={key} className="block text-right text-sm text-zinc-700">
                  {label}
                  <input
                    type={type}
                    dir={type === "tel" ? "ltr" : undefined}
                    value={form.personal[key]}
                    onChange={(e) => updatePersonal({ [key]: e.target.value })}
                    className={inputClass}
                  />
                </label>
              ))}
            </div>
          </section>

          <section className={sectionClass}>
            <h2 className={headingClass}>תאריכים</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {dateFields.map(([key, label]) => (
                <label key={key} className="block text-right text-sm text-zinc-700">
                  {label}
                  <input
                    type="date"
                    value={form.dates[key]}
                    onChange={(e) =>
                      update({ dates: { ...form.dates, [key]: e.target.value } })
                    }
                    className={inputClass}
                  />
                  <span className="mt-1 block text-xs text-zinc-500">
                    {formatHebrewDateShort(form.dates[key])}
                  </span>
                </label>
              ))}
            </div>
          </section>

          <section className={sectionClass}>
            <h2 className={headingClass}>ציוד</h2>
            {CATEGORIES.map((category) => {
              const list = catalog.filter((i) => i.category === category);
              const selected = list.filter((i) => (form.items[i.id] || 0) > 0);
              return (
                <details
                  key={category}
                  open={list.some((i) => (original.items[i.id] || 0) > 0)}
                  className="mb-2 rounded-xl border border-zinc-200 px-4 py-3"
                >
                  <summary className="cursor-pointer text-right text-sm font-semibold text-zinc-800">
                    {getCategoryLabel(category)}
                    {selected.length > 0 && (
                      <span className="text-brand"> ({selected.length} נבחרו)</span>
                    )}
                  </summary>
                  <ul className="mt-2 divide-y divide-zinc-100">
                    {list.map((item) => {
                      const quantity = form.items[item.id] || 0;
                      const max = maxQuantity(item.id, form.items);
                      const button =
                        "h-9 w-9 rounded-full border border-zinc-300 bg-white text-lg disabled:opacity-40";
                      return (
                        <li
                          key={item.id}
                          className="flex items-center justify-between gap-3 py-2"
                        >
                          <span
                            className={`text-sm ${quantity > 0 ? "font-semibold text-zinc-900" : "text-zinc-600"}`}
                          >
                            {item.name}
                            {item.price > 0 && ` · ${item.price} ₪`}
                          </span>
                          <span className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              aria-label={`הפחתת ${item.name}`}
                              disabled={quantity <= 0}
                              onClick={() => setQuantity(item.id, quantity - 1)}
                              className={button}
                            >
                              −
                            </button>
                            <span className="w-6 text-center font-bold">
                              {quantity}
                            </span>
                            <button
                              type="button"
                              aria-label={`הוספת ${item.name}`}
                              disabled={quantity >= max}
                              onClick={() => setQuantity(item.id, quantity + 1)}
                              className={button}
                            >
                              +
                            </button>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </details>
              );
            })}
          </section>

          <section className={sectionClass}>
            <h2 className={headingClass}>פיקדון ותשלום</h2>
            <div className="flex gap-4 text-sm">
              {(["cheque", "cash"] as const).map((option) => (
                <label key={option} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="deposit"
                    checked={form.deposit.option === option}
                    onChange={() =>
                      update({
                        deposit: {
                          ...form.deposit,
                          option,
                          depositAmount: option === "cash" ? 1000 : 0,
                        },
                      })
                    }
                  />
                  {option === "cash" ? "מזומן 1000 ₪" : "צ׳ק"}
                </label>
              ))}
            </div>
            <label className="mt-4 block text-right text-sm text-zinc-700">
              הערות
              <textarea
                rows={2}
                value={form.notes || ""}
                onChange={(e) => update({ notes: e.target.value })}
                className={inputClass}
              />
            </label>
            <label className="mt-3 block text-right text-sm text-zinc-700">
              חיוב נוסף (₪)
              <input
                type="number"
                min={0}
                value={form.extraChargeAmount || ""}
                onChange={(e) =>
                  update({
                    extraChargeAmount: Math.max(0, parseFloat(e.target.value) || 0),
                  })
                }
                className={inputClass}
              />
            </label>
          </section>

          <div className="mt-6 rounded-xl bg-brand-soft/30 p-4 text-center">
            <div className="text-lg font-bold text-brand">
              סה״כ: {totals.totalToPayNow} ₪
            </div>
            {difference !== 0 && (
              <div className="mt-1 text-sm text-zinc-700">
                לפני השינוי: {original.totals.totalToPayNow} ₪ ·{" "}
                <strong>
                  {difference > 0
                    ? `לגבות עוד ${difference} ₪`
                    : `להחזיר ${-difference} ₪`}
                </strong>
              </div>
            )}
          </div>

          <label className="mt-4 flex items-center justify-center gap-2 text-sm text-zinc-700">
            <input
              type="checkbox"
              checked={sendReceipt}
              onChange={(e) => setSendReceipt(e.target.checked)}
            />
            לשלוח קבלה מעודכנת למייל הגמ״ח
          </label>

          {error && (
            <p role="alert" className="mt-4 text-center text-sm text-red-600">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="mt-4 w-full rounded-xl bg-brand py-4 text-lg font-bold text-white hover:bg-brand-dark disabled:opacity-70"
          >
            {saving ? "שומר…" : "שמירת השינויים"}
          </button>
          <Link
            href="/search"
            className="mt-3 block text-center text-sm text-zinc-500 hover:text-brand"
          >
            ביטול, בלי לשמור
          </Link>
        </form>
      </main>
    </div>
  );
}
