import "server-only";

import { fetchAsCurrentUser } from "@/lib/auth";
import type { UserRecord } from "@/types";

export async function listUsers(): Promise<UserRecord[]> {
  return fetchAsCurrentUser<UserRecord[]>("/api/users?limit=500");
}
