import { createHash, randomUUID } from "node:crypto";
import { hashCredential, openConsent, sealConsent, verifyPkce } from "./crypto";
import { parseScopes, type Consent } from "./schemas";

describe("OAuth consent and PKCE", () => {
  const browser = "browser-secret";
  const consent: Consent = {
    clientId: "https://client.example/metadata",
    clientName: "Client",
    redirectUri: "http://127.0.0.1:3210/callback",
    scopes: ["transactions:read"],
    resource: "https://trackcrow.example/mcp",
    codeChallenge: "a".repeat(43),
    nonce: randomUUID(),
    browserHash: hashCredential(browser),
    expiresAt: Date.now() + 600000,
  };
  const originalNextAuthSecret = process.env.NEXTAUTH_SECRET;
  const originalConsentSecret = process.env.OAUTH_CONSENT_SECRET;

  beforeEach(() => {
    delete process.env.OAUTH_CONSENT_SECRET;
    process.env.NEXTAUTH_SECRET = "test-consent-secret";
  });

  afterAll(() => {
    if (originalNextAuthSecret === undefined) {
      delete process.env.NEXTAUTH_SECRET;
    } else {
      process.env.NEXTAUTH_SECRET = originalNextAuthSecret;
    }
    if (originalConsentSecret === undefined) {
      delete process.env.OAUTH_CONSENT_SECRET;
    } else {
      process.env.OAUTH_CONSENT_SECRET = originalConsentSecret;
    }
  });

  it("round-trips authenticated state bound to one browser", () => {
    const sealed = sealConsent(consent);
    expect(openConsent(sealed, browser)).toEqual(consent);
    expect(() => openConsent(sealed, "another-browser")).toThrow(
      "invalid_request",
    );
    expect(() => openConsent(sealed, undefined)).toThrow("invalid_request");
    const changed = Buffer.from(sealed, "base64url");
    changed[30] ^= 1;
    expect(() => openConsent(changed.toString("base64url"), browser)).toThrow(
      "invalid_request",
    );
    expect(() =>
      openConsent(
        sealConsent({ ...consent, expiresAt: Date.now() - 1 }),
        browser,
      ),
    ).toThrow("invalid_request");
  });

  it("prefers OAUTH_CONSENT_SECRET over NEXTAUTH_SECRET when configured", () => {
    process.env.OAUTH_CONSENT_SECRET = "dedicated-consent-secret";
    process.env.NEXTAUTH_SECRET = "different-nextauth-secret";

    const sealed = sealConsent(consent);
    expect(openConsent(sealed, browser)).toEqual(consent);

    // Falling back to NEXTAUTH_SECRET alone must fail to decrypt a token sealed with OAUTH_CONSENT_SECRET.
    delete process.env.OAUTH_CONSENT_SECRET;
    expect(() => openConsent(sealed, browser)).toThrow("invalid_request");
  });

  it("falls back to NEXTAUTH_SECRET when OAUTH_CONSENT_SECRET is unset", () => {
    delete process.env.OAUTH_CONSENT_SECRET;
    process.env.NEXTAUTH_SECRET = "fallback-nextauth-secret";

    const sealed = sealConsent(consent);
    expect(openConsent(sealed, browser)).toEqual(consent);
  });

  it("throws when neither OAUTH_CONSENT_SECRET nor NEXTAUTH_SECRET is configured", () => {
    delete process.env.OAUTH_CONSENT_SECRET;
    delete process.env.NEXTAUTH_SECRET;

    expect(() => sealConsent(consent)).toThrow(
      "OAUTH_CONSENT_SECRET or NEXTAUTH_SECRET is required",
    );
  });

  it("requires valid S256 verifiers", () => {
    const verifier = "a".repeat(43);
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    expect(verifyPkce(verifier, challenge)).toBe(true);
    expect(verifyPkce("b".repeat(43), challenge)).toBe(false);
    expect(verifyPkce("short", challenge)).toBe(false);
    expect(verifyPkce("!".repeat(43), challenge)).toBe(false);
  });
  it("accepts subsets but excludes SMS and unknown scopes", () => {
    expect(
      parseScopes("transactions:write transactions:read transactions:read"),
    ).toEqual(["transactions:write", "transactions:read"]);
    for (const scope of [
      null,
      "",
      "sms:import",
      "transactions:read sms:import",
      "openid",
    ])
      expect(() => parseScopes(scope)).toThrow("invalid_scope");
  });
});
