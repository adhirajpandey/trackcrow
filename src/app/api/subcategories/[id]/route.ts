import { withCsrfProtection } from "@/server/api/csrf";
import { withRouteLogging } from "@/server/api/logging";
import {
  patchSubcategory as patchSubcategoryHandler,
  removeSubcategory as removeSubcategoryHandler,
} from "@/server/modules/categories/controller";

export const PATCH = withRouteLogging(withCsrfProtection(patchSubcategoryHandler));
export const DELETE = withRouteLogging(withCsrfProtection(removeSubcategoryHandler));
