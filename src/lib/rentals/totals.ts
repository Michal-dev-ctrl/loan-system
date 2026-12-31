import { catalog } from "../../app/rental/items/catalog";
import type { DepositDetails, RentalTotals } from "./types";

type TotalsInput = {
  items: Record<string, number>;
  deposit: Pick<DepositDetails, "option" | "depositAmount" | "donationAmount">;
  extraChargeAmount?: number;
};

export type CalculatedTotals = RentalTotals & {
  /** מחיר ההשכרה לפני הכלל שהתרומה מכסה מזוודת חופה */
  rentalTotalBeforeCover: number;
  chuppahCoveredByDonation: boolean;
};

export function calculateTotals({
  items,
  deposit,
  extraChargeAmount = 0,
}: TotalsInput): CalculatedTotals {
  const lineTotal = (item: (typeof catalog)[number]) =>
    (items[item.id] || 0) * item.price;
  const sum = (list: typeof catalog) =>
    list.reduce((total, item) => total + lineTotal(item), 0);

  const purchaseTotal = sum(catalog.filter((i) => i.category === "purchase"));
  const rentalItems = catalog.filter((i) => i.category !== "purchase");
  const rentalTotalBeforeCover = sum(rentalItems);

  // הכלל: רק אם לוקחים *רק* מזוודת חופה והתרומה מכסה – לא גובים עליה בנפרד
  const chuppah = catalog.find((i) => i.id === "extra-chuppah-kit");
  const chuppahCoveredByDonation =
    !!chuppah &&
    lineTotal(chuppah) > 0 &&
    !rentalItems.some((i) => i.id !== chuppah.id && (items[i.id] || 0) > 0) &&
    deposit.donationAmount >= chuppah.price;

  const rentalTotal = chuppahCoveredByDonation ? 0 : rentalTotalBeforeCover;
  return {
    donation: deposit.donationAmount,
    depositAmount: deposit.depositAmount,
    purchaseTotal,
    rentalTotal,
    totalToPayNow:
      deposit.donationAmount +
      purchaseTotal +
      rentalTotal +
      (deposit.option === "cash" ? deposit.depositAmount : 0) +
      Math.max(0, extraChargeAmount),
    rentalTotalBeforeCover,
    chuppahCoveredByDonation,
  };
}
