jest.unmock("@/lib/logger");

describe("logger", () => {
  beforeEach(() => {
    jest.resetModules();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("keeps structured error details and request context intact", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    const { createRequestContext, logger, withRequestContext } = await import("./logger");

    withRequestContext(
      createRequestContext({
        requestId: "req-123",
        method: "POST",
        path: "/api/test",
      }),
      () => {
        logger.error(
          {
            event: "test.failed",
            message: "Request failed",
            token: "secret-token",
          },
          new Error("boom")
        );
      }
    );

    expect(errorSpy).toHaveBeenCalledTimes(1);

    const payload = JSON.parse(errorSpy.mock.calls[0][0] as string);
    expect(payload).toMatchObject({
      level: "error",
      event: "test.failed",
      message: "Request failed",
      requestId: "req-123",
      method: "POST",
      path: "/api/test",
      token: "[REDACTED]",
    });
    expect(payload.error).toMatchObject({
      name: "Error",
      message: "boom",
    });
  });

  it("redacts tokens, secrets, raw SMS text, and authorization cookies/headers recursively", async () => {
    const infoSpy = jest.spyOn(console, "info").mockImplementation(() => {});
    const { logger } = await import("./logger");

    logger.info({
      event: "security.audit",
      message: "Safe log message",
      tokenUuid: "token-uuid-visible",
      id_token: "google-id-token",
      apiToken: "tc_pat_secret",
      clientSecret: "oauth-client-secret",
      secret: "generic-secret",
      "x-api-key": "api-key-val",
      sms_text: "Rs 450 debited from A/c XX1234",
      rawSms: "Paid Rs 999 to Merchant",
      rawMessage: "OTP is 123456",
      headers: {
        Authorization: "Bearer super-secret",
        "Proxy-Authorization": "Basic abc",
        Cookie: "next-auth.session-token=xyz",
        "Set-Cookie": "session=abc; HttpOnly",
      },
    });

    expect(infoSpy).toHaveBeenCalledTimes(1);
    const payload = JSON.parse(infoSpy.mock.calls[0][0] as string);

    expect(payload).toMatchObject({
      event: "security.audit",
      message: "Safe log message",
      tokenUuid: "token-uuid-visible",
      id_token: "[REDACTED]",
      apiToken: "[REDACTED]",
      clientSecret: "[REDACTED]",
      secret: "[REDACTED]",
      "x-api-key": "[REDACTED]",
      sms_text: "[REDACTED]",
      rawSms: "[REDACTED]",
      rawMessage: "[REDACTED]",
      headers: {
        Authorization: "[REDACTED]",
        "Proxy-Authorization": "[REDACTED]",
        Cookie: "[REDACTED]",
        "Set-Cookie": "[REDACTED]",
      },
    });
  });
});
