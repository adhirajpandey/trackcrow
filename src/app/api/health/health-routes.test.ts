jest.mock("@/lib/prisma-rewrite", () => ({
  __esModule: true,
  default: {
    $queryRaw: jest.fn(),
  },
}));

import prisma from "@/lib/prisma-rewrite";

import { GET as getHealth } from "./route";
import { GET as getReady } from "./ready/route";

const mockQueryRaw = jest.mocked(prisma.$queryRaw);

describe("health endpoints", () => {
  const originalEnv = {
    DATABASE_URL: process.env.DATABASE_URL,
    NEXTAUTH_SECRET: process.env.NEXTAUTH_SECRET,
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.DATABASE_URL = "postgresql://localhost:5434/trackcrow";
    process.env.NEXTAUTH_SECRET = "test-secret";
    process.env.GOOGLE_CLIENT_ID = "test-google-client-id";
    process.env.GOOGLE_CLIENT_SECRET = "test-google-client-secret";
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

  it("returns 200 { status: 'ok' } for GET /api/health without touching the DB", async () => {
    const response = await getHealth();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual({ status: "ok" });
    expect(mockQueryRaw).not.toHaveBeenCalled();
  });

  it("returns 200 { status: 'ready' } when env is configured and DB answers SELECT 1", async () => {
    mockQueryRaw.mockResolvedValueOnce([{ "?column?": 1 }] as never);

    const response = await getReady();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual({ status: "ready" });
    expect(mockQueryRaw).toHaveBeenCalledTimes(1);
  });

  it("returns 503 { status: 'degraded' } without leaking secret names when required auth env is missing", async () => {
    delete process.env.NEXTAUTH_SECRET;

    const response = await getReady();
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = await response.json();
    expect(body).toEqual({ status: "degraded" });
    expect(JSON.stringify(body)).not.toContain("NEXTAUTH_SECRET");
    expect(mockQueryRaw).not.toHaveBeenCalled();
  });

  it("returns 503 { status: 'degraded' } without leaking DB details when SELECT 1 fails", async () => {
    mockQueryRaw.mockRejectedValueOnce(new Error("password authentication failed"));

    const response = await getReady();
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = await response.json();
    expect(body).toEqual({ status: "degraded" });
    expect(JSON.stringify(body)).not.toContain("password");
  });
});
