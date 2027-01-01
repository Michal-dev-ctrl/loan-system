import Link from "next/link";
import { AppHeader } from "../components/AppHeader";
import { redirect } from "next/navigation";
import { isLoginRequired, safeNextPath } from "../../lib/auth/token";
import { LoginForm } from "./LoginForm";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { next } = await searchParams;
  const nextPath = safeNextPath(typeof next === "string" ? next : null);

  if (!isLoginRequired()) redirect(nextPath);

  return (
    <div className="app-page text-foreground">
      <AppHeader />
      <main className="mx-auto flex max-w-md flex-col items-stretch px-4 py-8 sm:py-10">
        <div className="rounded-2xl border border-brand-soft/60 bg-white p-6 shadow-[0_4px_20px_rgba(200,90,108,0.08)]">
          <h1 className="text-2xl font-bold text-brand text-center">
            כניסה לצוות הגמ״ח
          </h1>
          <p className="mt-2 text-center text-sm text-brand-dark">
            החיפוש וההחזרות פתוחים לצוות בלבד
          </p>
          <LoginForm nextPath={nextPath} />
          <p className="mt-6 border-t border-zinc-100 pt-5 text-center text-sm text-zinc-600">
            להזמנה חדשה לא צריך סיסמה
          </p>
          <Link
            href="/rental/personal-details"
            className="mt-3 block w-full rounded-xl border-2 border-brand/50 bg-white py-3 text-center font-semibold text-brand-dark hover:bg-brand-soft"
          >
            + הזמנה חדשה
          </Link>
        </div>
      </main>
    </div>
  );
}
