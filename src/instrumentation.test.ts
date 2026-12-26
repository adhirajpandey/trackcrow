import { logger } from "@/lib/logger";

import { onRequestError } from "./instrumentation";

describe("instrumentation onRequestError", () => {
  const originalRuntime = process.env.NEXT_RUNTIME;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.NEXT_RUNTIME = "nodejs";
  });

  afterAll(() => {
    if (originalRuntime === undefined) {
      delete process.env.NEXT_RUNTIME;
    } else {
      process.env.NEXT_RUNTIME = originalRuntime;
    }
  });

  it("logs unhandled request errors with structured routing metadata and digest", async () => {
    const error = Object.assign(new Error("RSC render failure"), {
      digest: "digest-abc-123",
    });

    await onRequestError(
      error,
      {
        path: "/transactions",
        method: "GET",
        headers: { cookie: "next-auth.session-token=secret" },
      },
      {
        routerKind: "App Router",
        routePath: "/transactions",
        routeType: "render",
        renderSource: "react-server-components",
        revalidateReason: undefined,
      }
    );

    expect(logger.error).toHaveBeenCalledWith(
      {
        event: "request.unhandled_error",
        message: "Unhandled Next.js request error",
        method: "GET",
        path: "/transactions",
        digest: "digest-abc-123",
        routerKind: "App Router",
        routePath: "/transactions",
        routeType: "render",
        renderSource: "react-server-components",
        revalidateReason: undefined,
      },
      error
    );
  });

  it("skips Node logger import on edge runtime", async () => {
    process.env.NEXT_RUNTIME = "edge";

    await onRequestError(
      new Error("edge failure"),
      { path: "/edge", method: "GET", headers: {} },
      {
        routerKind: "App Router",
        routePath: "/edge",
        routeType: "proxy",
        revalidateReason: undefined,
      }
    );

    expect(logger.error).not.toHaveBeenCalled();
  });
});
