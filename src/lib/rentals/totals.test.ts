import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { maxQuantity } from "./limits";
import { buildReturnReminder, todayInIsrael, whatsappUrl } from "./reminder";
import { calculateTotals } from "./totals";
import type { SavedRental } from "./types";

const cash = { option: "cash" as const, depositAmount: 1000, donationAmount: 60 };
const cheque = { option: "cheque" as const, depositAmount: 0, donationAmount: 60 };

describe("order totals", () => {
  it("adds cash deposit, donation, purchases and extra charge", () => {
    const t = calculateTotals({
      items: { "purchase-balloons": 2, "basic-table": 1 },
      deposit: cash,
      extraChargeAmount: 50,
    });
    assert.equal(t.purchaseTotal, 10);
    assert.equal(t.totalToPayNow, 1120);
  });

  it("covers a chuppah kit by the donation only when rented alone", () => {
    const alone = calculateTotals({ items: { "extra-chuppah-kit": 1, "purchase-balloons": 1 }, deposit: cheque });
    assert.equal(alone.totalToPayNow, 65);
    assert.equal(alone.chuppahCoveredByDonation, true);
    const withMore = calculateTotals({ items: { "extra-chuppah-kit": 1, "basic-table": 1 }, deposit: cheque });
    assert.equal(withMore.totalToPayNow, 120);
  });
});

describe("quantity limits", () => {
  it("shares the arch limit between arch types", () => {
    assert.equal(maxQuantity("basic-arch-tol", { "basic-arch-flowers": 6 }), 2);
    assert.equal(maxQuantity("basic-table", {}), 1);
  });
});

describe("return reminder", () => {
  const rental = {
    id: "7",
    personal: { firstName: "רחל", lastName: "כהן", phone1: "050-1234567", phone2: "" },
    dates: { pickupDate: "2027-01-05", returnDate: "2027-01-07" },
  } as SavedRental;

  it("words upcoming and late returns differently", () => {
    assert.match(buildReturnReminder(rental, "2027-01-07"), /החזרת הציוד.*07-01-27/);
    assert.match(buildReturnReminder(rental, "2027-01-08"), /היה אמור לחזור/);
  });

  it("builds a WhatsApp link and uses Israel's date", () => {
    assert.match(whatsappUrl("050-1234567", "א")!, /^https:\/\/wa\.me\/972501234567\?text=/);
    assert.equal(whatsappUrl("02-5817999", "א"), null);
    assert.equal(todayInIsrael(new Date("2026-12-31T23:00:00Z")), "2027-01-01");
  });
});
