import { NextResponse } from "next/server";
import { Resend } from "resend";
import { catalog } from "../../rental/items/catalog";
import {
  canEditOrder,
  isStaff,
  unauthorized,
} from "../../../lib/auth/server";
import { buildReceiptContent } from "../../../lib/email/buildReceipt";
import { getRentalById } from "../../../lib/rentals/store";
import {
  explainResendError,
  missingResendKeyMessage,
  resolveReceiptDestination,
} from "../../../lib/email/receipt";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getResendClient(): Resend | null {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) return null;
  return new Resend(key);
}

const FROM =
  process.env.RESEND_FROM?.trim() ||
  "גמ״ח אור לכלה <onboarding@resend.dev>";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { rentalId?: unknown; to?: unknown };
    const rentalId =
      typeof body.rentalId === "string" ? body.rentalId.trim() : "";
    if (!rentalId) {
      return NextResponse.json({ error: "חסר מספר הזמנה" }, { status: 400 });
    }
    if (!(await isStaff()) && !(await canEditOrder(rentalId))) {
      return unauthorized();
    }

    const resend = getResendClient();
    if (!resend) {
      return NextResponse.json(
        { error: missingResendKeyMessage() },
        { status: 500 },
      );
    }

    // הקבלה נבנית מההזמנה השמורה, ולא מטקסט שנשלח מהדפדפן
    const rental = await getRentalById(rentalId);
    if (!rental) {
      return NextResponse.json({ error: "הזמנה לא נמצאה" }, { status: 404 });
    }

    const requested = typeof body.to === "string" ? body.to : undefined;
    const { to: destination, customerEmail } =
      resolveReceiptDestination(requested);
    const receipt = buildReceiptContent(rental, catalog, { customerEmail });

    const { data, error } = await resend.emails.send({
      from: FROM,
      to: [destination],
      subject: receipt.subject,
      text: receipt.text,
      html: receipt.html,
    });

    if (error) {
      console.error("Resend refused the receipt", error);
      return NextResponse.json(
        { error: explainResendError(error.message, destination) },
        { status: 502 },
      );
    }

    return NextResponse.json({
      success: true,
      id: data?.id,
      sentTo: destination,
    });
  } catch (e) {
    console.error("POST /api/send-receipt failed", e);
    return NextResponse.json(
      { error: "שליחת המייל נכשלה. נסי שוב." },
      { status: 500 },
    );
  }
}
