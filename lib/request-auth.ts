import "server-only";

import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";

export function isAuthenticated(): boolean {
  const token = cookies().get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export function requireApiAuth(): NextResponse | null {
  if (isAuthenticated()) {
    return null;
  }

  return NextResponse.json(
    { error: "Unauthorized. Please log in first." },
    { status: 401 }
  );
}
