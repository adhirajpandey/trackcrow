jest.mock("next-auth", () => ({
  getServerSession: jest.fn(),
}));

jest.mock("next/navigation", () => ({
  redirect: jest.fn(),
}));

import { getServerSession } from "next-auth";

import { requireSessionUser } from "./session";

const getServerSessionMock = jest.mocked(getServerSession);

describe("requireSessionUser CSRF enforcement", () => {
  const originalNextAuthUrl = process.env.NEXTAUTH_URL;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.NEXTAUTH_URL = "https://trackcrow.example";
    getServerSessionMock.mockResolvedValue({
      user: { uuid: "user-1" },
    } as never);
  });

  afterAll(() => {
    if (originalNextAuthUrl === undefined) {
      delete process.env.NEXTAUTH_URL;
    } else {
      process.env.NEXTAUTH_URL = originalNextAuthUrl;
    }
  });

  it("returns FORBIDDEN for cross-origin cookie mutations before resolving session", async () => {
    const result = await requireSessionUser(
      new Request("https://trackcrow.example/api/tokens", {
        method: "POST",
        headers: {
          origin: "https://evil.example",
          "sec-fetch-site": "cross-site",
        },
      })
    );

    expect(result).toEqual({ ok: false, error: "FORBIDDEN" });
    expect(getServerSessionMock).not.toHaveBeenCalled();
  });

  it("allows same-origin cookie mutations and resolves session", async () => {
    const result = await requireSessionUser(
      new Request("https://trackcrow.example/api/tokens", {
        method: "POST",
        headers: {
          origin: "https://trackcrow.example",
          "sec-fetch-site": "same-origin",
        },
      })
    );

    expect(result).toEqual({ ok: true, data: { userUuid: "user-1" } });
    expect(getServerSessionMock).toHaveBeenCalledTimes(1);
  });

  it("allows GET requests without Origin headers", async () => {
    const result = await requireSessionUser(
      new Request("https://trackcrow.example/api/tokens", { method: "GET" })
    );

    expect(result).toEqual({ ok: true, data: { userUuid: "user-1" } });
  });
});
