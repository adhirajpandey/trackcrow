import { getTrustedClientIp } from "./client-ip";

describe("getTrustedClientIp", () => {
  const originalTrustedHeader = process.env.TRUSTED_IP_HEADER;

  beforeEach(() => {
    delete process.env.TRUSTED_IP_HEADER;
  });

  afterAll(() => {
    if (originalTrustedHeader === undefined) {
      delete process.env.TRUSTED_IP_HEADER;
    } else {
      process.env.TRUSTED_IP_HEADER = originalTrustedHeader;
    }
  });

  it("prefers x-vercel-forwarded-for and takes the first trimmed IP", () => {
    const request = new Request("https://trackcrow.example/mcp", {
      headers: {
        "x-vercel-forwarded-for": " 203.0.113.10, 198.51.100.4 ",
        "x-real-ip": "192.0.2.8",
      },
    });
    expect(getTrustedClientIp(request)).toBe("203.0.113.10");
  });

  it("falls back to x-real-ip when Vercel header is absent", () => {
    const request = new Request("https://trackcrow.example/mcp", {
      headers: { "x-real-ip": " 2001:db8::1 " },
    });
    expect(getTrustedClientIp(request)).toBe("2001:db8::1");
  });

  it("never trusts generic x-forwarded-for by default", () => {
    const request = new Request("https://trackcrow.example/mcp", {
      headers: { "x-forwarded-for": "203.0.113.10" },
    });
    expect(getTrustedClientIp(request)).toBe("unknown");
  });

  it("rejects malformed or spoofed non-IP header values", () => {
    const request = new Request("https://trackcrow.example/mcp", {
      headers: {
        "x-vercel-forwarded-for": "not-an-ip-bucket-bypass",
        "x-real-ip": "also-not-an-ip",
      },
    });
    expect(getTrustedClientIp(request)).toBe("unknown");
  });

  it("honors TRUSTED_IP_HEADER exclusively when configured", () => {
    process.env.TRUSTED_IP_HEADER = "cf-connecting-ip";

    const valid = new Request("https://trackcrow.example/mcp", {
      headers: {
        "cf-connecting-ip": "198.51.100.77",
        "x-vercel-forwarded-for": "203.0.113.10",
        "x-real-ip": "192.0.2.8",
      },
    });
    expect(getTrustedClientIp(valid)).toBe("198.51.100.77");

    const missingConfigured = new Request("https://trackcrow.example/mcp", {
      headers: {
        "x-vercel-forwarded-for": "203.0.113.10",
        "x-real-ip": "192.0.2.8",
      },
    });
    expect(getTrustedClientIp(missingConfigured)).toBe("unknown");
  });
});
