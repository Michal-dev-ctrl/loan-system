import { NextResponse } from "next/server";
import {
  createRental,
  getStoreInfo,
  listRentals,
} from "../../../lib/rentals/store";
import type { SavedRental } from "../../../lib/rentals/types";
import {
  cookieOptions,
  isStaff,
  unauthorized,
} from "../../../lib/auth/server";
import {
  ORDER_COOKIE,
  ORDER_MAX_AGE_SECONDS,
  createOrderToken,
} from "../../../lib/auth/token";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isStaff())) return unauthorized();
  try {
    const rentals = await listRentals();
    return NextResponse.json({
      rentals,
      store: getStoreInfo(),
    });
  } catch (error) {
    console.error("GET /api/rentals failed", error);
    return NextResponse.json(
      { error: "שגיאה בטעינת ההזמנות מהשרת" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<SavedRental>;
    if (!body?.personal?.firstName || !body?.personal?.lastName || !body.deposit || !body.dates || !body.totals) {
      return NextResponse.json(
        { error: "חסרים פרטים לשמירת ההזמנה" },
        { status: 400 },
      );
    }

    const rental = await createRental({
      personal: body.personal,
      deposit: body.deposit,
      dates: body.dates,
      items: body.items || {},
      totals: body.totals,
      notes: body.notes,
      extraChargeAmount: body.extraChargeAmount,
    });

    const response = NextResponse.json({ rental }, { status: 201 });
    const orderToken = createOrderToken(rental.id);
    if (orderToken) {
      response.cookies.set(
        ORDER_COOKIE,
        orderToken,
        cookieOptions(ORDER_MAX_AGE_SECONDS),
      );
    }
    return response;
  } catch (error) {
    console.error("POST /api/rentals failed", error);
    const message =
      error instanceof Error ? error.message : "שגיאה בשמירת ההזמנה";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
