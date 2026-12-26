import type { Instrumentation } from "next";

function extractErrorDigest(error: unknown): string | undefined {
  if (
    error &&
    typeof error === "object" &&
    "digest" in error &&
    typeof (error as { digest?: unknown }).digest === "string"
  ) {
    return (error as { digest: string }).digest;
  }
  return undefined;
}

export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request,
  context
) => {
  if (process.env.NEXT_RUNTIME === "edge") {
    return;
  }

  const { logger } = await import("@/lib/logger");
  logger.error(
    {
      event: "request.unhandled_error",
      message: "Unhandled Next.js request error",
      method: request.method,
      path: request.path,
      digest: extractErrorDigest(error),
      routerKind: context.routerKind,
      routePath: context.routePath,
      routeType: context.routeType,
      renderSource: context.renderSource,
      revalidateReason: context.revalidateReason,
    },
    error
  );
};
