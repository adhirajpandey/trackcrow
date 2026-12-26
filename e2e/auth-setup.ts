import type { BrowserContext } from "@playwright/test";
import { encode } from "next-auth/jwt";

export interface E2eUser {
  uuid: string;
  email: string;
  name: string;
}

export const E2E_STRESS_USER: E2eUser = {
  uuid: "e2e00000-0000-4000-8000-000000000001",
  email: "e2e-stress@trackcrow.invalid",
  name: "E2E Stress User",
};

export const E2E_EMPTY_USER: E2eUser = {
  uuid: "e2e00000-0000-4000-8000-000000000002",
  email: "e2e-empty@trackcrow.invalid",
  name: "E2E Empty User",
};

export type E2eUserKind = "stress" | "empty";

export const DEFAULT_E2E_BASE_URL = "http://127.0.0.1:3100";

export function getE2eUser(kind: E2eUserKind): E2eUser {
  return kind === "empty" ? E2E_EMPTY_USER : E2E_STRESS_USER;
}

export function assertSafeE2eDatabaseUrl(databaseUrl = process.env.DATABASE_URL): void {
  if (!databaseUrl) {
    throw new Error(
      "E2E auth setup requires DATABASE_URL to point to trackcrow_e2e_test on 127.0.0.1 or localhost."
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(databaseUrl);
  } catch {
    throw new Error("E2E auth setup received an invalid DATABASE_URL.");
  }

  const hostAllowed = parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
  const dbName = parsed.pathname.replace(/^\//, "");

  if (!hostAllowed || dbName !== "trackcrow_e2e_test") {
    throw new Error(
      `Refusing to mint E2E session cookie against non-E2E database (host=${parsed.hostname}, db=${dbName}). Expected 127.0.0.1/localhost and trackcrow_e2e_test.`
    );
  }
}

export interface MintSessionCookieOptions {
  user: E2eUser;
  baseURL?: string;
  secret?: string;
  databaseUrl?: string;
}

export async function mintSessionCookie({
  user,
  baseURL = process.env.PLAYWRIGHT_BASE_URL ?? DEFAULT_E2E_BASE_URL,
  secret = process.env.NEXTAUTH_SECRET,
  databaseUrl = process.env.DATABASE_URL,
}: MintSessionCookieOptions) {
  assertSafeE2eDatabaseUrl(databaseUrl);

  if (!secret) {
    throw new Error("E2E auth setup requires NEXTAUTH_SECRET to mint a NextAuth session token.");
  }

  const token = await encode({
    secret,
    maxAge: 60 * 60 * 24,
    token: {
      sub: user.uuid,
      uuid: user.uuid,
      email: user.email,
      name: user.name,
      image: null,
      subscription: 0,
    },
  });

  const parsedUrl = new URL(baseURL);
  const isHttps = parsedUrl.protocol === "https:";

  return {
    name: isHttps ? "__Secure-next-auth.session-token" : "next-auth.session-token",
    value: token,
    domain: parsedUrl.hostname,
    path: "/",
    httpOnly: true,
    sameSite: "Lax" as const,
    secure: isHttps,
  };
}

export async function authenticateContext(
  context: BrowserContext,
  userKind: E2eUserKind,
  baseURL = process.env.PLAYWRIGHT_BASE_URL ?? DEFAULT_E2E_BASE_URL
): Promise<void> {
  const cookie = await mintSessionCookie({
    user: getE2eUser(userKind),
    baseURL,
  });
  await context.addCookies([cookie]);
}
