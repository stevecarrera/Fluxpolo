import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { consumePendingGoogleSignIn } from "@/lib/googleSignInRedirect";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { Users } from "lucide-react";

interface Invitation {
  id: string;
  team_id: string;
  email: string;
  status: string;
  created_at: string;
  expires_at: string | null;
  inviter_email: string | null;
  team_name: string | null;
  team: {
    name: string;
  };
}

interface PreviewInvitation {
  id: string;
  team_name: string | null;
  inviter_email: string | null;
  status: string;
  expires_at: string | null;
}

export default function AcceptInvite() {
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [previewInvitation, setPreviewInvitation] = useState<PreviewInvitation | null>(null);
  const [loadError, setLoadError] = useState<
    "expired" | "wrong_account" | "already_accepted" | "unverified" | "error" | null
  >(null);
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();
  const navigate = useNavigate();
  const { invitationId } = useParams<{ invitationId: string }>();


  useEffect(() => {
    // Store current URL for redirect after login
    if (!user && invitationId) {
      sessionStorage.setItem("redirectAfterLogin", `/app/accept-invite/${invitationId}`);
    }
    
    if (user) {
      consumePendingGoogleSignIn();
      fetchInvitations();
    } else if (invitationId) {
      // Fetch preview invitation for unauthenticated users
      fetchPreviewInvitation();
    } else {
      setLoading(false);
    }
  }, [user, invitationId]);

  const fetchPreviewInvitation = async () => {
    try {
      const { data, error } = await supabase
        .rpc("get_invitation_preview", { invitation_id: invitationId });

      if (error) throw error;
      
      const row = Array.isArray(data) ? data[0] : data;
      if (row) {
        setPreviewInvitation({
          id: invitationId!,
          team_name: row.team_name,
          inviter_email: row.inviter_first_name, // only username part, no email exposed
          status: row.status,
          expires_at: row.expires_at,
        });
      }
    } catch (error) {
      console.error("Error fetching preview invitation:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchInvitations = async () => {
    try {
      setLoadError(null);

      // If we have a specific invitation ID in the URL, fetch that one
      if (invitationId) {
        const { data, error } = await supabase
          .from("team_invitations")
          .select(`
            id,
            team_id,
            email,
            status,
            created_at,
            expires_at,
            inviter_email,
            team_name,
            teams(name)
          `)
          .eq("id", invitationId)
          .maybeSingle();

        if (error) throw error;

        if (!data) {
          // Either the invite doesn't exist, or it was sent to a different address
          const { data: preview } = await supabase.rpc("get_invitation_preview", {
            invitation_id: invitationId,
          });
          const row: any = Array.isArray(preview) ? preview[0] : preview;
          const emailConfirmed = Boolean(
            (user as any)?.email_confirmed_at || (user as any)?.confirmed_at
          );
          if (!row) {
            setLoadError("expired");
          } else if (row.status === "accepted") {
            setLoadError("already_accepted");
          } else if (!emailConfirmed) {
            setLoadError("unverified");
          } else {
            setLoadError("wrong_account");
          }
        } else if (data.status !== "pending") {
          setLoadError(data.status === "accepted" ? "already_accepted" : "expired");
        } else if (data.expires_at && new Date(data.expires_at) < new Date()) {
          setLoadError("expired");
        } else {
          setInvitations([{
            ...data,
            team: data.teams,
          } as any]);
        }
      } else {
        // Fetch all pending invitations for the user's email
        const { data, error } = await supabase
          .from("team_invitations")
          .select(`
            id,
            team_id,
            email,
            status,
            created_at,
            expires_at,
            inviter_email,
            team_name,
            teams(name)
          `)
          .eq("email", user?.email)
          .eq("status", "pending");

        if (error) throw error;

        setInvitations((data || []).map(inv => ({
          ...inv,
          team: inv.teams,
        })) as any);
      }
    } catch (error) {
      console.error("Error fetching invitations:", error);
      setLoadError("error");
      toast.error("Failed to load invitations");
    } finally {
      setLoading(false);
    }
  };

  const handleAccept = async (invitation: Invitation) => {
    if (!user) {
      sessionStorage.setItem("redirectAfterLogin", `/app/accept-invite/${invitation.id}`);
      navigate("/app/auth");
      return;
    }

    // Client-side expiration check
    if (invitation.expires_at && new Date(invitation.expires_at) < new Date()) {
      toast.error("This invitation has expired. Please ask the team owner for a new one.");
      return;
    }

    try {
      // Server-side validated: verifies email match and expiry, then creates the role
      const { error: rpcError } = await supabase.rpc("accept_team_invitation", {
        invitation_id: invitation.id,
      });

      if (rpcError) throw rpcError;

      toast.success("Invitation accepted!");
      navigate("/app");
    } catch (error: any) {
      console.error("Error accepting invitation:", error);
      toast.error(error.message || "Failed to accept invitation");
    }
  };


  const handleDecline = async (invitationId: string) => {
    try {
      const { error } = await supabase
        .from("team_invitations")
        .update({ status: "declined" })
        .eq("id", invitationId);

      if (error) throw error;

      toast.success("Invitation declined");
      fetchInvitations();
    } catch (error: any) {
      console.error("Error declining invitation:", error);
      toast.error(error.message || "Failed to decline invitation");
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-muted-foreground">Loading invitation...</p>
      </div>
    );
  }

  // Pre-auth view - show compelling invitation preview
  if (!user && previewInvitation) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-background via-background to-primary/5 p-4">
        <div className="max-w-md mx-auto pt-12">
          <Card className="border-primary/20">
            <CardHeader className="text-center pb-2">
              <div className="mx-auto w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mb-4">
                <Users className="w-8 h-8 text-primary" />
              </div>
              <CardTitle className="text-2xl">You're Invited!</CardTitle>
              <CardDescription className="text-base mt-2">
                {previewInvitation.inviter_email ? (
                  <>
                    <span className="font-medium text-foreground">{previewInvitation.inviter_email}</span>
                    {" invited you to join"}
                  </>
                ) : (
                  "You've been invited to join"
                )}
              </CardDescription>
            </CardHeader>
            <CardContent className="text-center space-y-6">
              <div className="py-4 px-6 bg-muted rounded-lg">
                <p className="text-xl font-semibold text-foreground">
                  {previewInvitation.team_name || "a team"}
                </p>
                <p className="text-sm text-muted-foreground mt-1">on FluxPolo</p>
              </div>
              
              <div className="space-y-3">
                <Button 
                  onClick={() => navigate("/app/auth?tab=signup")} 
                  className="w-full"
                  size="lg"
                >
                  Create Account to Join
                </Button>
                <Button
                  onClick={() => navigate("/app/auth?tab=signin")}
                  className="w-full"
                  size="lg"
                  variant="outline"
                >
                  Sign In
                </Button>
                <p className="text-xs text-muted-foreground">
                  Already have an account? Sign in to accept this invitation.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // Pre-auth view - no invitation found or expired
  if (!user && !previewInvitation && invitationId) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-background via-background to-primary/5 p-4">
        <div className="max-w-md mx-auto pt-12">
          <Card>
            <CardHeader>
              <CardTitle>Invitation Unavailable</CardTitle>
              <CardDescription>
                This invitation has expired or has already been used. Ask your coach to send a new
                one — or sign in if you've already joined.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button onClick={() => navigate("/app/auth")}>Sign In</Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }


  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-primary/5 p-4">
      <div className="max-w-2xl mx-auto pt-12">
        <h1 className="text-3xl font-bold text-foreground mb-8">Team Invitations</h1>

        {!user ? (
          <Card>
            <CardHeader>
              <CardTitle>Sign In Required</CardTitle>
              <CardDescription>
                Please sign in or create an account to view invitations
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button onClick={() => navigate("/app/auth")}>Sign In / Sign Up</Button>
            </CardContent>
          </Card>
        ) : invitations.length === 0 ? (
          <Card>
            <CardContent className="pt-6">
              <p className="text-muted-foreground text-center">
                {!invitationId
                  ? "No pending invitations"
                  : loadError === "expired"
                  ? "This invitation has expired. Ask your coach to send a new one."
                  : loadError === "already_accepted"
                  ? "You've already accepted this invitation. Head to your dashboard to see the team."
                  : loadError === "unverified"
                  ? "Please confirm your email address first — check your inbox for the confirmation link, then reload this page to accept the invitation."
                  : loadError === "wrong_account"
                  ? `This invitation was sent to a different email address. Sign in with the address your coach invited${
                      user?.email ? ` — you're currently signed in as ${user.email}` : ""
                    }.`
                  : loadError === "error"
                  ? "We couldn't load this invitation. Please refresh and try again."
                  : "This invitation is no longer available"}
              </p>
              <div className="flex justify-center mt-4">
                <Button onClick={() => navigate("/app")}>Go to Dashboard</Button>
              </div>
            </CardContent>
          </Card>

        ) : (
          <div className="space-y-4">
            {invitations.map((invitation) => (
              <Card key={invitation.id}>
                <CardHeader>
                  <CardTitle>{invitation.team_name || invitation.team?.name}</CardTitle>
                  <CardDescription>
                    Invited by {invitation.inviter_email || "Unknown"}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex gap-2">
                    <Button onClick={() => handleAccept(invitation)}>
                      Accept
                    </Button>
                    <Button variant="outline" onClick={() => handleDecline(invitation.id)}>
                      Decline
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
