jest.mock("@/lib/prisma-rewrite", () => ({
  __esModule: true,
  default: {
    user: {
      findUnique: jest.fn(),
    },
  },
}));

jest.mock("@/server/modules/users/service", () => ({
  ensureUserBootstrap: jest.fn(),
}));

import prisma from "@/lib/prisma-rewrite";
import { ensureUserBootstrap } from "@/server/modules/users/service";

import { authOptions, SESSION_MAX_AGE_SECONDS } from "./auth";

const mockFindUnique = jest.mocked(prisma.user.findUnique);
const mockEnsureUserBootstrap = jest.mocked(ensureUserBootstrap);

describe("authOptions session config", () => {
  it("configures a 14-day JWT session lifetime", () => {
    expect(authOptions.session?.strategy).toBe("jwt");
    expect(authOptions.session?.maxAge).toBe(14 * 24 * 60 * 60);
    expect(SESSION_MAX_AGE_SECONDS).toBe(14 * 24 * 60 * 60);
  });
});

describe("authOptions callbacks.signIn", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockEnsureUserBootstrap.mockResolvedValue({
      ok: true,
      data: {
        id: 1,
        uuid: "user-uuid",
        email: "user@example.com",
        name: "User Name",
        image: null,
        subscription: 0,
      },
    } as never);
  });

  it("allows Google sign-in when profile.email_verified is strictly true", async () => {
    const signIn = authOptions.callbacks?.signIn;

    await expect(
      signIn?.({
        user: { email: "user@example.com", name: "User Name", image: null },
        account: { provider: "google", type: "oauth", providerAccountId: "sub-1" },
        profile: { email: "user@example.com", email_verified: true },
      } as never)
    ).resolves.toBe(true);

    expect(mockEnsureUserBootstrap).toHaveBeenCalledWith({
      email: "user@example.com",
      name: "User Name",
      image: null,
      provider: "google",
    });
  });

  it.each([
    { label: "false", profile: { email_verified: false } },
    { label: "missing email_verified", profile: {} },
    { label: "missing profile", profile: undefined },
    { label: "string 'true'", profile: { email_verified: "true" } },
  ])("rejects Google sign-in when email_verified is $label", async ({ profile }) => {
    const signIn = authOptions.callbacks?.signIn;

    await expect(
      signIn?.({
        user: { email: "user@example.com", name: "User Name", image: null },
        account: { provider: "google", type: "oauth", providerAccountId: "sub-1" },
        profile,
      } as never)
    ).resolves.toBe(false);

    expect(mockEnsureUserBootstrap).not.toHaveBeenCalled();
  });

  it("rejects sign-in when user email is missing", async () => {
    const signIn = authOptions.callbacks?.signIn;

    await expect(
      signIn?.({
        user: { email: null, name: "User Name", image: null },
        account: { provider: "google", type: "oauth", providerAccountId: "sub-1" },
        profile: { email_verified: true },
      } as never)
    ).resolves.toBe(false);

    expect(mockEnsureUserBootstrap).not.toHaveBeenCalled();
  });
});

describe("authOptions callbacks.jwt", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("hydrates the token image from the database when the session token is missing it", async () => {
    mockFindUnique.mockResolvedValue({
      id: 1,
      uuid: "user-uuid",
      email: "user@example.com",
      name: "User Name",
      image: "https://lh3.googleusercontent.com/a/profile-image",
      provider: "google",
      subscription: 0,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    });

    const jwt = authOptions.callbacks?.jwt;

    await expect(
      jwt?.({
        token: {
          email: "user@example.com",
          image: null,
        },
        user: undefined,
        account: undefined,
        profile: undefined,
        trigger: "update",
        isNewUser: false,
        session: undefined,
      } as never)
    ).resolves.toMatchObject({
      uuid: "user-uuid",
      email: "user@example.com",
      name: "User Name",
      image: "https://lh3.googleusercontent.com/a/profile-image",
    });

    expect(mockFindUnique).toHaveBeenCalledWith({
      where: { email: "user@example.com" },
      select: {
        id: true,
        uuid: true,
        email: true,
        name: true,
        image: true,
        subscription: true,
      },
    });
  });

  it("prefers the current provider image during sign-in when Google returns one", async () => {
    mockFindUnique.mockResolvedValue({
      id: 1,
      uuid: "user-uuid",
      email: "user@example.com",
      name: "User Name",
      image: null,
      provider: "google",
      subscription: 0,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    });

    const jwt = authOptions.callbacks?.jwt;

    await expect(
      jwt?.({
        token: {},
        user: {
          email: "user@example.com",
          image: "https://lh3.googleusercontent.com/a/new-profile-image",
        },
        account: {
          provider: "google",
          type: "oauth",
          providerAccountId: "provider-account-id",
        },
        profile: undefined,
        trigger: "signIn",
        isNewUser: false,
        session: undefined,
      } as never)
    ).resolves.toMatchObject({
      image: "https://lh3.googleusercontent.com/a/new-profile-image",
    });
  });
});
