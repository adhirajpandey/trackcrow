import { NextResponse } from "next/server";

import { logger } from "@/lib/logger";
import prisma from "@/lib/prisma-rewrite";

export const dynamic = "force-dynamic";

const READY_TIMEOUT_MS = 2000;
const REQUIRED_ENV_VARS = [
  "DATABASE_URL",
  "NEXTAUTH_SECRET",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
] as const;

async function checkDatabaseWithTimeout(timeoutMs: number): Promise<void> {
  let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutHandle = setTimeout(() => {
      reject(new Error("Database readiness check timed out"));
    }, timeoutMs);
  });

  try {
    await Promise.race([prisma.$queryRaw`SELECT 1`, timeoutPromise]);
  } finally {
    if (timeoutHandle !== undefined) {
      clearTimeout(timeoutHandle);
    }
  }
}

export async function GET() {
  const missingEnvCount = REQUIRED_ENV_VARS.filter(
    (name) => !process.env[name]?.trim()
  ).length;

  if (missingEnvCount > 0) {
    logger.warn({
      event: "health.ready.env_missing",
      missingEnvCount,
      message: "Readiness probe failed due to missing required environment variables",
    });
    return NextResponse.json(
      { status: "degraded" },
      {
        status: 503,
        headers: { "cache-control": "no-store" },
      }
    );
  }

  try {
    await checkDatabaseWithTimeout(READY_TIMEOUT_MS);
    return NextResponse.json(
      { status: "ready" },
      {
        status: 200,
        headers: { "cache-control": "no-store" },
      }
    );
  } catch (error) {
    logger.error(
      {
        event: "health.ready.db_failed",
        message: "Readiness probe database check failed",
      },
      error
    );
    return NextResponse.json(
      { status: "degraded" },
      {
        status: 503,
        headers: { "cache-control": "no-store" },
      }
    );
  }
}
