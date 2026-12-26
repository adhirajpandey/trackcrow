import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Every Android release uploads its APK under this name, so this always gives the newest one.
const APK_URL = "https://github.com/adhirajpandey/trackcrow/releases/latest/download/trackcrow.apk";

/** Starts the download from our own address. If the file can't be found, people stay on the install page. */
export async function GET(request: Request) {
  const file = await fetch(APK_URL, { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(8000) }).catch(() => null);
  const target = file?.ok ? file.url : new URL("/install?download=unavailable", request.url);
  return NextResponse.redirect(target, { status: 302, headers: { "Cache-Control": "no-store" } });
}
