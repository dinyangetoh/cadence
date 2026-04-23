import { NextResponse } from "next/server";

import { auth } from "@/auth";

function isDemoBuild(): boolean {
  const v = process.env.NEXT_PUBLIC_DEMO_MODE;
  return v === "1" || v === "true";
}

export default auth((req) => {
  if (isDemoBuild()) return NextResponse.next();

  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/api/auth")) return NextResponse.next();
  if (pathname === "/login" || pathname === "/signup") {
    if (req.auth) return NextResponse.redirect(new URL("/", req.url));
    return NextResponse.next();
  }

  if (!req.auth) {
    const login = new URL("/login", req.url);
    login.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(login);
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
