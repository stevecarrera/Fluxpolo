import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { Resend } from "npm:resend@2.0.0";
import { clientIp, escapeHtml } from "../_shared/securityHelpers.ts";

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const RESET_REDIRECT_URL = "https://fluxpolo.com/app/auth";
const MAX_PER_EMAIL_PER_HOUR = 3;
const MAX_PER_IP_PER_HOUR = 10;

// The same answer whether or not the account exists, the request was limited, or sending failed.
const successResponse = () =>
  new Response(JSON.stringify({ success: true }), {
    status: 200,
    headers: { "Content-Type": "application/json", ...corsHeaders },
  });

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json().catch(() => null);
    const rawEmail = body?.email;

    if (!rawEmail || typeof rawEmail !== "string" || !rawEmail.trim()) {
      return new Response(JSON.stringify({ error: "Email is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }
    const email = rawEmail.trim().toLowerCase();

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Rate limit: at most 3 per email and 10 per IP in an hour. Every request is recorded.
    const ip = clientIp(req.headers);
    const emailHash = await sha256Hex(email);
    const ipHash = await sha256Hex(ip ?? "unknown");
    const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();

    const [emailCount, ipCount] = await Promise.all([
      supabaseAdmin
        .from("password_reset_attempts")
        .select("id", { count: "exact", head: true })
        .eq("email_hash", emailHash)
        .gte("created_at", hourAgo),
      ip
        ? supabaseAdmin
            .from("password_reset_attempts")
            .select("id", { count: "exact", head: true })
            .eq("ip_hash", ipHash)
            .gte("created_at", hourAgo)
        : Promise.resolve({ count: 0, error: null }),
    ]);

    const { error: insertError } = await supabaseAdmin
      .from("password_reset_attempts")
      .insert({ email_hash: emailHash, ip_hash: ipHash });

    // Opportunistic clean-up of old rows; a failure here never blocks the request.
    const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
    const { error: cleanupError } = await supabaseAdmin
      .from("password_reset_attempts")
      .delete()
      .lt("created_at", twoDaysAgo);
    if (cleanupError) console.warn("password_reset_attempts clean-up failed:", cleanupError.message);

    // If the limit cannot be checked, send nothing rather than send without a limit.
    const limitUnknown = !!emailCount.error || !!ipCount.error || !!insertError;
    if (limitUnknown) {
      console.error("Password reset rate limit check failed:", emailCount.error ?? ipCount.error ?? insertError);
    }
    const limited =
      limitUnknown ||
      (emailCount.count ?? 0) >= MAX_PER_EMAIL_PER_HOUR ||
      (ipCount.count ?? 0) >= MAX_PER_IP_PER_HOUR;
    if (limited) {
      console.warn("Password reset request not sent (rate limited)");
      return successResponse();
    }

    // Generate a password reset link. The destination is fixed; any redirectTo in the request is ignored.
    const { data, error } = await supabaseAdmin.auth.admin.generateLink({
      type: "recovery",
      email,
      options: {
        redirectTo: RESET_REDIRECT_URL,
      },
    });

    if (error) {
      console.error("Error generating reset link:", error.message);
      // Don't reveal whether the email exists
      return successResponse();
    }

    const actionLink = data.properties?.action_link;
    if (!actionLink) {
      console.error("No action_link in response");
      return successResponse();
    }
    const resetUrl = escapeHtml(actionLink);

    const logoUrl = "https://fluxpolo.com/lovable-uploads/b0ba6938-b7a6-4d7d-9189-d92dc0edf633.png";

    const htmlEmail = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin:0;padding:0;background-color:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f4f5;padding:40px 20px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background-color:#1a1a2e;border-radius:16px;overflow:hidden;">
          <!-- Header -->
          <tr>
            <td align="center" style="padding:32px 40px 24px;">
              <div style="background-color:#ffffff;border-radius:12px;padding:12px 20px;display:inline-block;">
                <img src="${logoUrl}" alt="Flux" width="180" style="display:block;" />
              </div>
            </td>
          </tr>
          <!-- Content -->
          <tr>
            <td style="padding:0 40px;">
              <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#ffffff;border-radius:12px;">
                <tr>
                  <td style="padding:32px;">
                    <h1 style="margin:0 0 16px;font-size:22px;font-weight:700;color:#1a1a2e;">Reset Your Password</h1>
                    <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#4a4a68;">
                      We received a request to reset your password. Click the button below to choose a new one.
                    </p>
                    <table width="100%" cellpadding="0" cellspacing="0">
                      <tr>
                        <td align="center">
                          <a href="${resetUrl}" style="display:inline-block;padding:14px 32px;background-color:#007AFF;color:#ffffff;text-decoration:none;border-radius:10px;font-size:16px;font-weight:600;">
                            Reset Password
                          </a>
                        </td>
                      </tr>
                    </table>
                    <p style="margin:24px 0 0;font-size:13px;line-height:1.5;color:#8888a0;">
                      If you didn't request this, you can safely ignore this email. This link will expire in 1 hour.
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td align="center" style="padding:24px 40px 32px;">
              <p style="margin:0;font-size:13px;color:#6a6a8a;">
                Flux — Water Polo Stats
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

    const emailResponse = await resend.emails.send({
      from: "Flux <noreply@contact.fluxpolo.com>",
      to: [email],
      reply_to: "hello@fluxpolo.com",
      subject: "Reset your password — Flux",
      html: htmlEmail,
    });

    if (emailResponse?.error) {
      console.error("Password reset email failed:", emailResponse.error);
    } else {
      console.log("Password reset email sent:", emailResponse?.data?.id);
    }

    return successResponse();
  } catch (error: any) {
    console.error("Error in send-password-reset:", error);
    return successResponse();
  }
});
