// Caller checks shared by the internal and admin-only edge functions.
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { bearerToken, safeEqual } from "./securityHelpers.ts";

export function createAdminClient(): SupabaseClient {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

/** True when the header value matches the named vault secret. */
export async function verifyInternalSecret(
  admin: SupabaseClient,
  secretName: string,
  presented: string | null,
): Promise<boolean> {
  if (!presented) return false;
  const { data, error } = await admin.rpc("verify_internal_secret", {
    secret_name: secretName,
    presented,
  });
  if (error) {
    console.error("verify_internal_secret failed:", error.message);
    return false;
  }
  return data === true;
}

/** True when the bearer token is the service role key (an internal call from another function). */
export function isServiceRoleBearer(req: Request): boolean {
  return safeEqual(
    bearerToken(req.headers.get("Authorization")),
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
  );
}

/** The signed-in user behind the bearer token, or null. The anon key is not a user and returns null. */
export async function getBearerUser(admin: SupabaseClient, req: Request) {
  const token = bearerToken(req.headers.get("Authorization"));
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user?.id) return null;
  return data.user;
}

/** True when the bearer token belongs to a signed-in admin. */
export async function isAdminBearer(admin: SupabaseClient, req: Request): Promise<boolean> {
  const user = await getBearerUser(admin, req);
  if (!user) return false;
  const { data, error } = await admin.rpc("is_admin", { check_user_id: user.id });
  if (error) {
    console.error("is_admin failed:", error.message);
    return false;
  }
  return data === true;
}
