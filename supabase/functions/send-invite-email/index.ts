import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { Resend } from "npm:resend@2.0.0";
import { createAdminClient, getBearerUser } from "../_shared/internalAuth.ts";
import {
  buildInviteLink,
  escapeHtml,
  resolveInvitationId,
  stripLineBreaks,
} from "../_shared/securityHelpers.ts";

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders },
  });

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Signed-in users only; the anon key is not a user.
    const admin = createAdminClient();
    const caller = await getBearerUser(admin, req);
    if (!caller) return json({ error: "Unauthorized" }, 401);

    // New clients send { invitationId }; older cached clients send { inviteLink, ... }.
    const body = await req.json().catch(() => null);
    const invitationId = resolveInvitationId(body);
    if (!invitationId) return json({ error: "A valid invitation is required" }, 400);

    const { data: invitation, error: invitationError } = await admin
      .from("team_invitations")
      .select("id, team_id, email, status, expires_at, inviter_email, team_name")
      .eq("id", invitationId)
      .maybeSingle();
    if (invitationError) throw invitationError;
    if (!invitation) return json({ error: "Invitation not found" }, 404);

    const { data: isOwner, error: ownerError } = await admin.rpc("is_team_owner", {
      check_user_id: caller.id,
      check_team_id: invitation.team_id,
    });
    if (ownerError) throw ownerError;
    if (isOwner !== true) return json({ error: "Forbidden" }, 403);

    const expired = !!invitation.expires_at && new Date(invitation.expires_at).getTime() <= Date.now();
    if (invitation.status !== "pending" || expired) {
      return json({ error: "Invitation is no longer pending" }, 400);
    }

    // Everything in the email comes from the stored invitation, never from the request.
    let storedTeamName: string | null = invitation.team_name;
    if (!storedTeamName) {
      const { data: team } = await admin.from("teams").select("name").eq("id", invitation.team_id).maybeSingle();
      storedTeamName = team?.name ?? null;
    }
    const rawTeamName = stripLineBreaks(storedTeamName) || "a team";
    const email: string = invitation.email;
    const teamName = escapeHtml(rawTeamName);
    const inviterEmail = escapeHtml(invitation.inviter_email || "A coach");
    const inviteLink = escapeHtml(buildInviteLink(invitation.id));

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
                    <h1 style="margin:0 0 16px;font-size:22px;font-weight:700;color:#1a1a2e;">You're Invited! 🤽</h1>
                    <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#4a4a68;">
                      <strong>${inviterEmail}</strong> has invited you to join <strong>${teamName}</strong> as an assistant coach on FluxPolo.
                    </p>
                    <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#4a4a68;">
                      FluxPolo is a water polo stat tracking app that lets your whole coaching staff track games together in real time.
                    </p>
                    <table width="100%" cellpadding="0" cellspacing="0">
                      <tr>
                        <td align="center">
                          <a href="${inviteLink}" style="display:inline-block;padding:14px 32px;background-color:#007AFF;color:#ffffff;text-decoration:none;border-radius:10px;font-size:16px;font-weight:600;">
                            Join the Team
                          </a>
                        </td>
                      </tr>
                    </table>
                    <p style="margin:24px 0 0;font-size:13px;line-height:1.5;color:#8888a0;">
                      You'll need to create an account to join. This invitation expires in 7 days.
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
      subject: `You've been invited to join ${rawTeamName} on FluxPolo`,
      html: htmlEmail,
    });

    console.log("Invite email sent:", emailResponse);

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  } catch (error: any) {
    console.error("Error in send-invite-email:", error);
    return new Response(JSON.stringify({ error: "Failed to send invitation email" }), {
      status: 500,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  }
});
