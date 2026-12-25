import { useState, useRef } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useTeamAccess } from "@/hooks/useTeamAccess";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Copy } from "lucide-react";

export function TeamInviteDialog() {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [invitationLink, setInvitationLink] = useState<string | null>(null);
  const { user } = useAuth();
  const { team, isOwner } = useTeamAccess();
  const inputRef = useRef<HTMLInputElement>(null);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!user || !team || !isOwner) {
      toast.error("Only team owners can send invitations");
      return;
    }

    if (!email) {
      toast.error("Please enter an email address");
      return;
    }

    setLoading(true);

    try {
      // Create the invitation in the database
      const { data: invitation, error } = await supabase
        .from("team_invitations")
        .insert({
          team_id: team.id,
          invited_by: user.id,
          email: email.toLowerCase().trim(),
          inviter_email: user.email,
          team_name: team.name,
        })
        .select()
        .single();

      if (error) throw error;

      // Generate shareable link
      const link = `${window.location.origin}/app/accept-invite/${invitation.id}`;
      setInvitationLink(link);

      // Fire-and-forget email send
      const sentEmail = email.toLowerCase().trim();
      supabase.functions.invoke("send-invite-email", {
        body: {
          invitationId: invitation.id,
          email: sentEmail,
          inviterEmail: user.email,
          teamName: team.name,
          inviteLink: link,
        },
      }).then(({ error }) => {
        if (error) console.warn("Invite email failed (link still available):", error);
      });

      toast.success(`Invitation sent to ${sentEmail}!`);
      setEmail("");
    } catch (error: any) {
      console.error("Error sending invitation:", error);
      toast.error(error.message || "Failed to send invitation");
    } finally {
      setLoading(false);
    }
  };

  const handleCopyLink = () => {
    if (!invitationLink) return;
    navigator.clipboard.writeText(invitationLink);
    toast.success("Link copied to clipboard!");
  };

  const handleOpenChange = (isOpen: boolean) => {
    setOpen(isOpen);
    if (!isOpen) {
      setInvitationLink(null);
      setEmail("");
    }
  };

  if (!isOwner) return null;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline">Invite Collaborator</Button>
      </DialogTrigger>
      <DialogContent 
        className="sm:max-w-md"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          inputRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>Invite Team Collaborator</DialogTitle>
          <DialogDescription>
            {invitationLink 
              ? "An invitation email has been sent. You can also share the link below." 
              : "Enter their email to send an invitation"}
          </DialogDescription>
        </DialogHeader>
        
        {!invitationLink ? (
          <form onSubmit={handleInvite} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email Address</Label>
              <Input
                ref={inputRef}
                id="email"
                type="email"
                placeholder="collaborator@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Sending..." : "Send Invitation"}
            </Button>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-2 p-3 bg-muted rounded-lg">
              <code className="flex-1 text-sm break-all">{invitationLink}</code>
              <Button size="icon" variant="ghost" onClick={handleCopyLink}>
                <Copy className="h-4 w-4" />
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              Share this link via text message, email, or any messaging app
            </p>
            <Button onClick={() => setOpen(false)} className="w-full">
              Done
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
