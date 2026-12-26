jest.mock("@/server/auth/session", () => ({
  requirePageSessionUser: jest.fn(),
}));

jest.mock("@/server/modules/api-tokens/service", () => ({
  listApiTokens: jest.fn(),
}));

jest.mock("@/server/modules/accounts/service", () => ({
  listAccounts: jest.fn(),
}));

jest.mock("./token-settings", () => ({
  TokenSettings: jest.fn(),
}));

import { requirePageSessionUser } from "@/server/auth/session";
import { listAccounts } from "@/server/modules/accounts/service";
import { listApiTokens } from "@/server/modules/api-tokens/service";

import SettingsPage from "./page";

const requirePageSessionUserMock = jest.mocked(requirePageSessionUser);
const listApiTokensMock = jest.mocked(listApiTokens);
const listAccountsMock = jest.mocked(listAccounts);

describe("settings page", () => {
  const originalIssuer = process.env.OAUTH_ISSUER_URL;
  const originalNextAuthUrl = process.env.NEXTAUTH_URL;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.OAUTH_ISSUER_URL = "https://trackcrow.example.com";
    delete process.env.NEXTAUTH_URL;
    requirePageSessionUserMock.mockResolvedValue({
      userUuid: "user-1",
      name: null,
      email: null,
      image: null,
    });
    listAccountsMock.mockResolvedValue({ ok: true, data: [] });
  });

  afterAll(() => {
    if (originalIssuer === undefined) {
      delete process.env.OAUTH_ISSUER_URL;
    } else {
      process.env.OAUTH_ISSUER_URL = originalIssuer;
    }
    if (originalNextAuthUrl === undefined) {
      delete process.env.NEXTAUTH_URL;
    } else {
      process.env.NEXTAUTH_URL = originalNextAuthUrl;
    }
  });

  it("propagates token lookup failures", async () => {
    listApiTokensMock.mockResolvedValue({
      ok: false,
      error: "INTERNAL_ERROR",
      details: undefined,
    });

    await expect(SettingsPage()).rejects.toThrow("Could not load settings");
  });

  it("derives mcpUrl from OAUTH_ISSUER_URL when configured", async () => {
    process.env.OAUTH_ISSUER_URL = "https://trackcrow.example.com/";
    process.env.NEXTAUTH_URL = "https://fallback.example.com";
    listApiTokensMock.mockResolvedValue({ ok: true, data: [] });

    const page = await SettingsPage();

    expect(page.props.initialTokens).toEqual([]);
    expect(page.props.initialAccounts).toEqual([]);
    expect(page.props.mcpUrl).toBe("https://trackcrow.example.com/mcp");
  });

  it("falls back to NEXTAUTH_URL when OAUTH_ISSUER_URL is unset", async () => {
    delete process.env.OAUTH_ISSUER_URL;
    process.env.NEXTAUTH_URL = "https://app.trackcrow.example.com";
    listApiTokensMock.mockResolvedValue({ ok: true, data: [] });

    const page = await SettingsPage();

    expect(page.props.mcpUrl).toBe("https://app.trackcrow.example.com/mcp");
  });

  it("falls back to relative /mcp when neither trusted URL env is configured", async () => {
    delete process.env.OAUTH_ISSUER_URL;
    delete process.env.NEXTAUTH_URL;
    listApiTokensMock.mockResolvedValue({ ok: true, data: [] });

    const page = await SettingsPage();

    expect(page.props.mcpUrl).toBe("/mcp");
  });
});
