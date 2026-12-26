import { OAuth2Client } from "google-auth-library";
import { z } from "zod";
import { fromServiceError, jsonError } from "@/server/api/responses";
import { requireSessionUser } from "@/server/auth/session";
import { resolveApiToken } from "@/server/modules/api-tokens/service";
import { deleteAccount, getMe } from "@/server/modules/users/service";

const google = new OAuth2Client();
const confirmation = z.object({
  confirmation: z.literal("DELETE"),
  account: z.string().min(1),
  idToken: z.string().min(1).optional(),
}).strict();

export async function POST(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return jsonError("Expected JSON", 415);
  const body = confirmation.safeParse(await request.json().catch(() => null));
  if (!body.success) return jsonError("Confirm account deletion", 400);

  const authorization = request.headers.get("authorization");
  const identity = authorization === null
    ? await requireSessionUser()
    : await resolveApiToken(authorization.match(/^Bearer\s+(\S+)$/i)?.[1] ?? "");
  if (!identity.ok)
    return identity.error === "UNAUTHORIZED" ? jsonError("Sign in again", 401) : fromServiceError(identity);
  const { userUuid } = identity.data;
  if (userUuid !== body.data.account) return jsonError("Account changed", 403);

  // A ledger token alone must never grant account administration.
  if (authorization !== null) {
    const audience = process.env.GOOGLE_CLIENT_ID;
    const { idToken } = body.data;
    if (!audience || !idToken) return jsonError("Verify your Google account", 403);
    const me = await getMe({ userUuid });
    if (!me.ok && me.error === "INTERNAL_ERROR") return fromServiceError(me);
    const ticket = await google.verifyIdToken({ audience, idToken }).catch(() => null);
    const payload = ticket?.getPayload();
    if (!me.ok || !payload?.email_verified || payload.email !== me.data.email)
      return jsonError("Verify the same Google account", 403);
  }
  await deleteAccount(userUuid);
  return new Response(null, { status: 204 });
}
