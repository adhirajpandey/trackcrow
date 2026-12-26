import { requirePageSessionUser } from "@/server/auth/session";
import { listAccounts } from "@/server/modules/accounts/service";
import { listApiTokens } from "@/server/modules/api-tokens/service";

import { TokenSettings } from "./token-settings";

function resolveTrustedOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

function getTrustedMcpUrl(): string {
  const origin =
    resolveTrustedOrigin(process.env.OAUTH_ISSUER_URL) ??
    resolveTrustedOrigin(process.env.NEXTAUTH_URL);
  return origin ? `${origin}/mcp` : "/mcp";
}

export default async function SettingsPage() {
  const mcpUrl = getTrustedMcpUrl();
  const user = await requirePageSessionUser();
  const [tokenResult, accountResult] = await Promise.all([
    listApiTokens({ userUuid: user.userUuid }),
    listAccounts({ userUuid: user.userUuid }),
  ]);
  if (!tokenResult.ok || !accountResult.ok) {
    throw new Error("Could not load settings");
  }
  const tokens = tokenResult.data.map((token) => ({
    ...token,
    createdAt: token.createdAt.toISOString(),
    lastUsedAt: token.lastUsedAt?.toISOString() ?? null,
    revokedAt: token.revokedAt?.toISOString() ?? null,
  }));

  return (
    <TokenSettings
      initialTokens={tokens}
      initialAccounts={accountResult.data}
      mcpUrl={mcpUrl}
    />
  );
}
