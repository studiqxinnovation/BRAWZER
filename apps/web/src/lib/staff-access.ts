import { type StaffAccess, staffAccessSchema } from "@brawzer/contracts";
import { cache } from "react";
import { type ServerResult, serverGet } from "./server-api";

/**
 * Server only: the signed-in member of staff's role and whether their account
 * has the second factor the console asks for. Deduplicated per request, so
 * the layout and each page's gate share one API call.
 */
export const getStaffAccess = cache((): Promise<ServerResult<StaffAccess>> =>
  serverGet("/console/access", staffAccessSchema),
);
