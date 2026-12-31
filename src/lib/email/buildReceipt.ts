import type { SavedRental } from "../rentals/types";

export type ReceiptCatalogItem = {
  id: string;
  name: string;
  price: number;
  category?: string;
};

export type BuiltReceipt = {
  subject: string;
  text: string;
  html: string;
};

function formatDisplayDate(iso: string): string {
  if (!iso || iso.length < 10) return "";
  const [y, m, d] = iso.slice(0, 10).split("-");
  const yy = y.length === 4 ? y.slice(-2) : y;
  return `${d}-${m}-${yy}`;
}

/** שעת יצירה נשמרת ב־UTC; מציגים לפי ישראל, אחרת אחרי חצות מופיע תאריך של אתמול */
function formatCreatedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return formatDisplayDate(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jerusalem",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date),
  );
}

function depositLabel(option: SavedRental["deposit"]["option"]): string {
  return option === "cheque" ? "צ'ק פיקדון + תרומה" : "פיקדון מזומן + תרומה";
}

function selectedItems(
  rental: SavedRental,
  catalog: ReceiptCatalogItem[],
): Array<{ name: string; qty: number; price: number; lineTotal: number }> {
  const rows: Array<{
    name: string;
    qty: number;
    price: number;
    lineTotal: number;
  }> = [];
  for (const item of catalog) {
    const qty = rental.items?.[item.id] || 0;
    if (qty <= 0) continue;
    rows.push({
      name: item.name,
      qty,
      price: item.price,
      lineTotal: qty * item.price,
    });
  }
  return rows;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** בונה קבלה מסודרת (טקסט + HTML בעברית) לשליחה במייל / WhatsApp */
export function buildReceiptContent(
  rental: SavedRental,
  catalog: ReceiptCatalogItem[],
  options?: { customerEmail?: string | null },
): BuiltReceipt {
  const customerEmail = options?.customerEmail?.trim() || null;
  const items = selectedItems(rental, catalog);
  const created = formatCreatedDate(rental.createdAt);
  const fullName =
    `${rental.personal.firstName} ${rental.personal.lastName}`.trim();

  const textLines: string[] = [];
  textLines.push('גמ"ח אור לכלה שמחת "יום טוב"');
  textLines.push("══════════════════════════");
  textLines.push("סיכום הזמנה וקבלה");
  textLines.push("");
  if (customerEmail) {
    textLines.push(`מייל לקוח (לתיעוד): ${customerEmail}`);
    textLines.push("");
  }
  textLines.push(`מספר הזמנה: ${rental.id}`);
  textLines.push(`תאריך יצירה: ${created || rental.createdAt}`);
  textLines.push("");
  textLines.push("— פרטי לקוח —");
  textLines.push(`שם: ${fullName}`);
  textLines.push(`טלפון 1: ${rental.personal.phone1}`);
  if (rental.personal.phone2) {
    textLines.push(`טלפון 2: ${rental.personal.phone2}`);
  }
  textLines.push("");
  textLines.push("— פיקדון ותרומה —");
  textLines.push(`סוג: ${depositLabel(rental.deposit.option)}`);
  textLines.push(`סכום פיקדון: ${rental.deposit.depositAmount} ₪`);
  textLines.push(`תרומה: ${rental.deposit.donationAmount} ₪`);
  textLines.push("");
  textLines.push("— תאריכים —");
  textLines.push(`לקיחה: ${formatDisplayDate(rental.dates.pickupDate)}`);
  textLines.push(`החזרה: ${formatDisplayDate(rental.dates.returnDate)}`);
  textLines.push("");
  textLines.push("— ציוד ופריטים —");
  if (items.length === 0) {
    textLines.push("לא נבחרו פריטים");
  } else {
    for (const row of items) {
      const pricePart =
        row.price > 0 ? ` · ${row.price} ₪ × ${row.qty} = ${row.lineTotal} ₪` : "";
      textLines.push(`• ${row.name} × ${row.qty}${pricePart}`);
    }
  }
  if (rental.notes?.trim()) {
    textLines.push("");
    textLines.push("— פרטים נוספים —");
    textLines.push(rental.notes.trim());
  }
  textLines.push("");
  textLines.push("— סכומים —");
  textLines.push(`תרומה: ${rental.totals.donation} ₪`);
  if (rental.deposit.option === "cash") {
    textLines.push(`פיקדון מזומן: ${rental.totals.depositAmount} ₪`);
  }
  textLines.push(`רכישת מוצרים: ${rental.totals.purchaseTotal} ₪`);
  if (rental.totals.rentalTotal > 0) {
    textLines.push(`השכרת ציוד: ${rental.totals.rentalTotal} ₪`);
  }
  if (
    typeof rental.extraChargeAmount === "number" &&
    rental.extraChargeAmount > 0
  ) {
    textLines.push(`חיוב נוסף: ${rental.extraChargeAmount} ₪`);
  }
  textLines.push(`סה"כ לתשלום עכשיו: ${rental.totals.totalToPayNow} ₪`);
  textLines.push("");
  textLines.push("תודה ובהצלחה!");
  textLines.push('גמ"ח אור לכלה שמחת "יום טוב"');

  // Gmail מוחק את <html dir> ו־<body>, לכן הכיוון מוגדר על כל אלמנט
  const rtl = "direction:rtl;text-align:right;";
  const cell = `${rtl}padding:7px 0;border-bottom:1px solid #f3e6e9;vertical-align:top;`;
  const row = (label: string, value: string, ltr = false) => `
        <tr>
          <td dir="rtl" style="${cell}color:#777;width:40%;">${escapeHtml(label)}</td>
          <td dir="rtl" style="${cell}font-weight:bold;">${
            ltr ? `<span dir="ltr">${escapeHtml(value)}</span>` : escapeHtml(value)
          }</td>
        </tr>`;
  const section = (title: string, rows: string) => `
      <h3 dir="rtl" style="${rtl}margin:22px 0 4px;color:#c85a6c;font-size:16px;">${title}</h3>
      <table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" style="direction:rtl;width:100%;border-collapse:collapse;font-size:14px;">${rows}
      </table>`;

  const itemHead = `${rtl}padding:8px;background:#f7f2f3;font-size:13px;`;
  const itemCell = `${rtl}padding:8px;border-bottom:1px solid #f3e6e9;`;
  const itemRowsHtml =
    items.length === 0
      ? `<tr><td dir="rtl" colspan="3" style="${itemCell}">לא נבחרו פריטים</td></tr>`
      : items
          .map(
            (item) => `
        <tr>
          <td dir="rtl" style="${itemCell}">${escapeHtml(item.name)}</td>
          <td dir="rtl" style="${itemCell}text-align:center;font-weight:bold;">${item.qty}</td>
          <td dir="rtl" style="${itemCell}">${item.price > 0 ? `${item.lineTotal} ₪` : "השאלה"}</td>
        </tr>`,
          )
          .join("");

  const extraCharge = rental.extraChargeAmount ?? 0;
  const html = `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:0;background:#f7f2f3;">
<div dir="rtl" style="${rtl}background:#f7f2f3;padding:16px 8px;font-family:Arial,Helvetica,sans-serif;color:#222;line-height:1.5;">
  <div dir="rtl" style="${rtl}max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #f0d6db;border-radius:12px;overflow:hidden;">
    <div dir="rtl" style="direction:rtl;background:#c85a6c;color:#ffffff;padding:20px 24px;text-align:center;">
      <div dir="rtl" style="font-size:20px;font-weight:bold;">גמ״ח אור לכלה שמחת ״יום טוב״</div>
      <div dir="rtl" style="margin-top:6px;font-size:14px;">סיכום הזמנה וקבלה</div>
    </div>
    <div dir="rtl" style="${rtl}padding:4px 24px 24px;">${section(
      "פרטי ההזמנה",
      row("מספר הזמנה", String(rental.id)) +
        row("תאריך יצירה", created || rental.createdAt) +
        row("תאריך לקיחה", formatDisplayDate(rental.dates.pickupDate)) +
        row("תאריך החזרה", formatDisplayDate(rental.dates.returnDate)),
    )}${section(
      "פרטי לקוח",
      row("שם", fullName) +
        row("טלפון 1", rental.personal.phone1, true) +
        (rental.personal.phone2
          ? row("טלפון 2", rental.personal.phone2, true)
          : "") +
        (customerEmail ? row("מייל לקוח (לתיעוד)", customerEmail, true) : ""),
    )}
      <h3 dir="rtl" style="${rtl}margin:22px 0 8px;color:#c85a6c;font-size:16px;">ציוד ופריטים</h3>
      <table dir="rtl" width="100%" cellpadding="0" cellspacing="0" style="direction:rtl;width:100%;border-collapse:collapse;font-size:14px;">
        <tr>
          <th dir="rtl" style="${itemHead}">פריט</th>
          <th dir="rtl" style="${itemHead}text-align:center;">כמות</th>
          <th dir="rtl" style="${itemHead}">סכום</th>
        </tr>${itemRowsHtml}
      </table>${
        rental.notes?.trim()
          ? `
      <h3 dir="rtl" style="${rtl}margin:22px 0 4px;color:#c85a6c;font-size:16px;">פרטים נוספים</h3>
      <div dir="rtl" style="${rtl}font-size:14px;white-space:pre-wrap;">${escapeHtml(rental.notes.trim())}</div>`
          : ""
      }${section(
        "תשלום",
        row("סוג פיקדון", depositLabel(rental.deposit.option)) +
          row("תרומה", `${rental.totals.donation} ₪`) +
          (rental.deposit.option === "cash"
            ? row("פיקדון מזומן", `${rental.totals.depositAmount} ₪`)
            : "") +
          (rental.totals.purchaseTotal > 0
            ? row("רכישת מוצרים", `${rental.totals.purchaseTotal} ₪`)
            : "") +
          (rental.totals.rentalTotal > 0
            ? row("השכרת ציוד", `${rental.totals.rentalTotal} ₪`)
            : "") +
          (extraCharge > 0 ? row("חיוב נוסף", `${extraCharge} ₪`) : ""),
      )}
      <div dir="rtl" style="direction:rtl;margin-top:18px;padding:14px;background:#fdf1f3;border-radius:8px;text-align:center;font-size:18px;font-weight:bold;color:#c85a6c;">
        סה״כ לתשלום עכשיו: ${rental.totals.totalToPayNow} ₪
      </div>
    </div>
    <div dir="rtl" style="direction:rtl;padding:14px 24px;background:#faf7f8;color:#666;font-size:12px;text-align:center;">
      תודה ובהצלחה · גמ״ח אור לכלה שמחת ״יום טוב״
    </div>
  </div>
</div>
</body>
</html>`;

  return {
    subject: `קבלה ממערכת ההשאלה של גמ״ח אור לכלה – הזמנה ${rental.id}`,
    text: textLines.join("\n"),
    html,
  };
}
