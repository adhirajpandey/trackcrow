import { isIP } from "node:net";

function parseIpCandidate(raw: string | null): string | null {
  if (!raw) return null;
  const first = raw.split(",")[0]?.trim();
  if (!first || first.length > 64) return null;
  const unwrapped =
    first.startsWith("[") && first.endsWith("]")
      ? first.slice(1, -1)
      : first;
  return isIP(unwrapped) !== 0 ? unwrapped : null;
}

/**
 * Extracts a validated client IP from trusted deployment headers.
 *
 * Precedence:
 * 1. Explicit `TRUSTED_IP_HEADER` (when configured by a self-hosted proxy;
 *    exclusively trusted so client-spoofed fallback headers cannot bypass it).
 * 2. Vercel edge `x-vercel-forwarded-for` (first valid IP).
 * 3. `x-real-ip` fallback (for reverse proxies that overwrite X-Real-IP).
 *
 * Generic `x-forwarded-for` is never trusted unless explicitly configured via
 * `TRUSTED_IP_HEADER`, and non-IP header values are rejected so attackers
 * cannot invent arbitrary rate-limit buckets.
 */
export function getTrustedClientIp(request: Request): string {
  const configuredHeader = process.env.TRUSTED_IP_HEADER?.trim().toLowerCase();
  if (configuredHeader) {
    return parseIpCandidate(request.headers.get(configuredHeader)) ?? "unknown";
  }

  const vercelIp = parseIpCandidate(
    request.headers.get("x-vercel-forwarded-for")
  );
  if (vercelIp) {
    return vercelIp;
  }

  const realIp = parseIpCandidate(request.headers.get("x-real-ip"));
  if (realIp) {
    return realIp;
  }

  return "unknown";
}
