import { withCsrfProtection } from "@/server/api/csrf";
import { withRouteLogging } from "@/server/api/logging";
import { patchAccount } from "@/server/modules/accounts/controller";

export const PATCH = withRouteLogging(withCsrfProtection(patchAccount));
