import {
  checkSameOriginCsrf,
  enforceCsrf,
  isMutatingMethod,
  withCsrfProtection,
} from "./csrf";

describe("CSRF protection", () => {
  const originalEnv = {
    NEXTAUTH_URL: process.env.NEXTAUTH_URL,
    OAUTH_ISSUER_URL: process.env.OAUTH_ISSUER_URL,
    VERCEL_URL: process.env.VERCEL_URL,
    VERCEL_PROJECT_PRODUCTION_URL: process.env.VERCEL_PROJECT_PRODUCTION_URL,
  };

  beforeEach(() => {
    process.env.NEXTAUTH_URL = "https://trackcrow.example";
    delete process.env.OAUTH_ISSUER_URL;
    delete process.env.VERCEL_URL;
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
  });

  afterAll(() => {
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  });

  it("identifies mutating HTTP methods", () => {
    expect(isMutatingMethod("POST")).toBe(true);
    expect(isMutatingMethod("patch")).toBe(true);
    expect(isMutatingMethod("PUT")).toBe(true);
    expect(isMutatingMethod("DELETE")).toBe(true);
    expect(isMutatingMethod("GET")).toBe(false);
    expect(isMutatingMethod("HEAD")).toBe(false);
    expect(isMutatingMethod("OPTIONS")).toBe(false);
  });

  it.each(["GET", "HEAD", "OPTIONS"])(
    "allows safe %s requests without Origin or Fetch Metadata headers",
    (method) => {
      const request = new Request("https://trackcrow.example/api/transactions", {
        method,
      });
      expect(checkSameOriginCsrf(request)).toEqual({ ok: true });
    }
  );

  it.each(["Bearer pat-123", "Token mobile-456", "Bearer tc_at_mcp"])(
    "never blocks mutating requests carrying Authorization header %s",
    (authorization) => {
      const request = new Request("https://trackcrow.example/api/transactions", {
        method: "POST",
        headers: {
          authorization,
          origin: "https://evil.example",
          "sec-fetch-site": "cross-site",
        },
      });
      expect(checkSameOriginCsrf(request)).toEqual({ ok: true });
      expect(enforceCsrf(request)).toBeNull();
    }
  );

  it.each(["POST", "PATCH", "PUT", "DELETE"])(
    "allows same-origin %s requests with matching Origin and Sec-Fetch-Site",
    (method) => {
      const request = new Request("https://trackcrow.example/api/tokens", {
        method,
        headers: {
          origin: "https://trackcrow.example",
          "sec-fetch-site": "same-origin",
        },
      });
      expect(checkSameOriginCsrf(request)).toEqual({ ok: true });
    }
  );

  it("rejects cross-site and sibling-subdomain origins", () => {
    const crossSite = new Request("https://trackcrow.example/api/tokens", {
      method: "POST",
      headers: {
        origin: "https://attacker.example",
        "sec-fetch-site": "cross-site",
      },
    });
    expect(checkSameOriginCsrf(crossSite).ok).toBe(false);

    const siblingSubdomain = new Request("https://trackcrow.example/api/tokens", {
      method: "POST",
      headers: {
        origin: "https://other.trackcrow.example",
        "sec-fetch-site": "same-site",
      },
    });
    expect(checkSameOriginCsrf(siblingSubdomain).ok).toBe(false);

    const nullOrigin = new Request("https://trackcrow.example/api/tokens", {
      method: "POST",
      headers: {
        origin: "null",
      },
    });
    expect(checkSameOriginCsrf(nullOrigin).ok).toBe(false);
  });

  it("rejects cookie mutations with no Origin, Referer, or Sec-Fetch-Site", () => {
    const request = new Request("https://trackcrow.example/api/categories/reset-defaults", {
      method: "POST",
    });
    expect(checkSameOriginCsrf(request)).toEqual({
      ok: false,
      reason: "missing_origin",
    });
  });

  it("supports same-origin Referer fallback when Origin is absent", () => {
    const valid = new Request("https://trackcrow.example/api/tokens", {
      method: "DELETE",
      headers: {
        referer: "https://trackcrow.example/settings",
      },
    });
    expect(checkSameOriginCsrf(valid)).toEqual({ ok: true });

    const invalid = new Request("https://trackcrow.example/api/tokens", {
      method: "DELETE",
      headers: {
        referer: "https://evil.example/settings",
      },
    });
    expect(checkSameOriginCsrf(invalid)).toEqual({
      ok: false,
      reason: "referer_mismatch",
    });
  });

  it("accepts Sec-Fetch-Site: same-origin when Origin and Referer are omitted", () => {
    const request = new Request("https://trackcrow.example/api/tokens", {
      method: "POST",
      headers: { "sec-fetch-site": "same-origin" },
    });
    expect(checkSameOriginCsrf(request)).toEqual({ ok: true });
  });

  it("falls back to request URL origin when trusted origin env vars are unset", () => {
    delete process.env.NEXTAUTH_URL;
    const request = new Request("http://localhost:3000/api/tokens", {
      method: "POST",
      headers: { origin: "http://localhost:3000" },
    });
    expect(checkSameOriginCsrf(request)).toEqual({ ok: true });
  });

  it("wraps route handlers and blocks forged requests with 403 before execution", async () => {
    const handler = jest.fn(async () => new Response("ok", { status: 200 }));
    const protectedHandler = withCsrfProtection(handler);

    const blocked = await protectedHandler(
      new Request("https://trackcrow.example/api/tokens", {
        method: "POST",
        headers: { origin: "https://evil.example" },
      }),
      {}
    );
    expect(blocked.status).toBe(403);
    expect(handler).not.toHaveBeenCalled();

    const allowed = await protectedHandler(
      new Request("https://trackcrow.example/api/tokens", {
        method: "POST",
        headers: {
          origin: "https://trackcrow.example",
          "sec-fetch-site": "same-origin",
        },
      }),
      {}
    );
    expect(allowed.status).toBe(200);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
