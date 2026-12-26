import { withCsrfProtection } from "@/server/api/csrf";
import { withRouteLogging } from "@/server/api/logging";
import { getAccounts, postAccount } from "@/server/modules/accounts/controller";

export const GET = withRouteLogging(getAccounts);
export const POST = withRouteLogging(withCsrfProtection(postAccount));
