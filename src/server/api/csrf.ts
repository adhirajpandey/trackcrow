import { logger } from "@/lib/logger";
import { jsonError } from "@/server/api/responses";

const MUTATING_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);
const ALLOWED_FETCH_SITES = new Set(["same-origin", "none"]);

type RouteHandler<TContext = unknown> = (
  request: Request,
  context: TContext
) => Response | Promise<Response>;

export type CsrfCheckResult =
  | { ok: true }
  | { ok: false; reason: string };

export function isMutatingMethod(method: string): boolean {
  return MUTATING_METHODS.has(method.toUpperCase());
}

function parseOrigin(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed === "null") return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

function parseHostAsHttpsOrigin(host: string | undefined): string | null {
  if (!host) return null;
  const trimmed = host.trim();
  if (!trimmed) return null;
  return parseOrigin(
    trimmed.startsWith("http://") || trimmed.startsWith("https://")
      ? trimmed
      : `https://${trimmed}`
  );
}

function getAllowedOrigins(request: Request): Set<string> {
  const origins = new Set<string>();

  for (const candidate of [
    parseOrigin(process.env.NEXTAUTH_URL),
    parseOrigin(process.env.OAUTH_ISSUER_URL),
    parseHostAsHttpsOrigin(process.env.VERCEL_URL),
    parseHostAsHttpsOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL),
  ]) {
    if (candidate) {
      origins.add(candidate);
    }
  }

  if (origins.size === 0) {
    const requestOrigin = parseOrigin(request.url);
    if (requestOrigin) {
      origins.add(requestOrigin);
    }
  }

  return origins;
}

/**
 * Verifies same-origin Fetch Metadata / Origin / Referer headers for
 * cookie-authenticated mutating requests. Requests carrying an Authorization
 * header (Bearer PAT, mobile token, or MCP token) are never blocked because
 * token-authenticated handlers never fall back to cookies.
 */
export function checkSameOriginCsrf(request: Request): CsrfCheckResult {
  if (!isMutatingMethod(request.method)) {
    return { ok: true };
  }

  if (request.headers.has("authorization")) {
    return { ok: true };
  }

  const fetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite && !ALLOWED_FETCH_SITES.has(fetchSite)) {
    return { ok: false, reason: `disallowed_fetch_site:${fetchSite}` };
  }

  const allowedOrigins = getAllowedOrigins(request);
  const rawOrigin = request.headers.get("origin");
  if (rawOrigin !== null) {
    const origin = parseOrigin(rawOrigin);
    if (!origin || !allowedOrigins.has(origin)) {
      return { ok: false, reason: "origin_mismatch" };
    }
    return { ok: true };
  }

  const rawReferer = request.headers.get("referer");
  if (rawReferer !== null) {
    const refererOrigin = parseOrigin(rawReferer);
    if (!refererOrigin || !allowedOrigins.has(refererOrigin)) {
      return { ok: false, reason: "referer_mismatch" };
    }
    return { ok: true };
  }

  if (fetchSite === "same-origin") {
    return { ok: true };
  }

  return { ok: false, reason: "missing_origin" };
}

export function enforceCsrf(request: Request): Response | null {
  const result = checkSameOriginCsrf(request);
  if (result.ok) {
    return null;
  }

  logger.warn({
    event: "csrf.rejected",
    reason: result.reason,
    method: request.method.toUpperCase(),
    path: new URL(request.url).pathname,
    message: "Cross-origin cookie mutation rejected",
  });
  return jsonError("Forbidden", 403);
}

export function withCsrfProtection<TContext = unknown>(
  handler: RouteHandler<TContext>
): RouteHandler<TContext> {
  return async function csrfProtectedHandler(request: Request, context: TContext) {
    const blocked = enforceCsrf(request);
    if (blocked) {
      return blocked;
    }
    return handler(request, context);
  };
}
