import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { Resend } from "npm:resend@2.0.0";
import { createAdminClient, isServiceRoleBearer, verifyInternalSecret } from "../_shared/internalAuth.ts";

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-internal-secret, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Only the signup trigger (x-internal-secret) or a service-role caller may send this email.
    const admin = createAdminClient();
    const authorized =
      isServiceRoleBearer(req) ||
      (await verifyInternalSecret(admin, "fluxpolo_welcome_email_secret", req.headers.get("x-internal-secret")));
    if (!authorized) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const { email, user_id } = await req.json();

    if (!email || typeof email !== "string") {
      return new Response(JSON.stringify({ error: "Email is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    // When a user id is given, the email must be that account's email.
    if (user_id !== undefined && user_id !== null) {
      const { data: userData, error: userError } =
        typeof user_id === "string" ? await admin.auth.admin.getUserById(user_id) : { data: null, error: null };
      const accountEmail = userData?.user?.email;
      if (userError || !accountEmail || accountEmail.toLowerCase() !== email.trim().toLowerCase()) {
        return new Response(JSON.stringify({ error: "Email does not match the account" }), {
          status: 400,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        });
      }
    }

    const logoUrl = "https://water-polo-stats.lovable.app/lovable-uploads/b0ba6938-b7a6-4d7d-9189-d92dc0edf633.png";
    const appUrl = "https://water-polo-stats.lovable.app/app";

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
                    <h1 style="margin:0 0 16px;font-size:22px;font-weight:700;color:#1a1a2e;">Welcome to FluxPolo! 🤽</h1>
                    <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#4a4a68;">
                      You're all set to start tracking water polo stats with FluxPolo—live game tracking, season analytics, offline mode, and more.
                    </p>
                    <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#4a4a68;">
                      Here's how to get started:
                    </p>
                    <ol style="margin:0 0 24px;padding-left:20px;font-size:15px;line-height:1.8;color:#4a4a68;">
                      <li>Create your team</li>
                      <li>Add your players</li>
                      <li>Start tracking your first game</li>
                    </ol>
                    <table width="100%" cellpadding="0" cellspacing="0">
                      <tr>
                        <td align="center">
                          <a href="${appUrl}" style="display:inline-block;padding:14px 32px;background-color:#007AFF;color:#ffffff;text-decoration:none;border-radius:10px;font-size:16px;font-weight:600;">
                            Open FluxPolo
                          </a>
                        </td>
                      </tr>
                    </table>
                    <p style="margin:24px 0 0;font-size:13px;line-height:1.5;color:#8888a0;">
                      Questions? Just reply to this email or reach out to <a href="mailto:stevegcarrera@gmail.com" style="color:#007AFF;">stevegcarrera@gmail.com</a>.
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
      subject: "Welcome to FluxPolo",
      html: htmlEmail,
    });

    console.log("Welcome email sent:", emailResponse);

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  } catch (error: any) {
    console.error("Error in send-welcome-email:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  }
});
