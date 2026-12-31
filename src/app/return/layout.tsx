import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { isStaff } from "../../lib/auth/server";

export default async function ReturnLayout({
  children,
}: {
  children: ReactNode;
}) {
  if (!(await isStaff())) redirect("/login?next=/search");
  return children;
}
