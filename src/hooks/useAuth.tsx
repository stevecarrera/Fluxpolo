import { useEffect, useState } from "react";
import { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { clearPendingGoogleSignIn, startPendingGoogleSignIn } from "@/lib/googleSignInRedirect";

// Last session seen on this page load. Every screen calls useAuth on its own,
// so without this each new screen would start as "still checking sign-in" and
// flash a loading state even though the answer is already known.
let knownSession: Session | null = null;
let sessionResolved = false;

function rememberSession(session: Session | null) {
  knownSession = session;
  sessionResolved = true;
}

export function useAuth() {
  const [user, setUser] = useState<User | null>(() => knownSession?.user ?? null);
  const [session, setSession] = useState<Session | null>(() => knownSession);
  const [loading, setLoading] = useState(() => !sessionResolved);

  useEffect(() => {
    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      rememberSession(session);
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
    });

    // Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      rememberSession(session);
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signInWithPassword = async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    return { data, error };
  };

  const signUp = async (email: string, password: string, referralSource?: string) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/app`,
        data: {
          referral_source: referralSource || null,
          signup_date: new Date().toISOString(),
        },
      },
    });
    return { data, error };
  };

  const signInOrSignUp = async (email: string, password: string) => {
    // Try to sign in first
    const { data: signInData, error: signInError } = await signInWithPassword(email, password);
    
    if (signInError) {
      // If sign in fails, try to sign up
      const { data: signUpData, error: signUpError } = await signUp(email, password);
      return { data: signUpData, error: signUpError, isNewUser: !signUpError };
    }
    
    return { data: signInData, error: signInError, isNewUser: false };
  };

  const signInWithGoogle = async (returnTo?: string): Promise<{ error: Error | null }> => {
    startPendingGoogleSignIn(returnTo);
    try {
      // Google returns to the homepage, which sends the coach on (see Landing).
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: window.location.origin,
        extraParams: {
          prompt: "select_account",
        },
      });
      if (result.error) clearPendingGoogleSignIn();
      return { error: result.error ?? null };
    } catch (e) {
      clearPendingGoogleSignIn();
      return { error: e instanceof Error ? e : new Error(String(e)) };
    }
  };

  const signInWithApple = async (returnTo?: string): Promise<{ error: Error | null }> => {
    startPendingGoogleSignIn(returnTo);
    try {
      // Apple returns to the homepage, which sends the coach on (see Landing).
      const result = await lovable.auth.signInWithOAuth("apple", {
        redirect_uri: window.location.origin,
      });
      if (result.error) clearPendingGoogleSignIn();
      return { error: result.error ?? null };
    } catch (e) {
      clearPendingGoogleSignIn();
      return { error: e instanceof Error ? e : new Error(String(e)) };
    }
  };

  const resetPassword = async (email: string) => {
    const response = await fetch(
      `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-password-reset`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({ email, redirectTo: `${window.location.origin}/app/auth` }),
      }
    );
    if (!response.ok) {
      const data = await response.json();
      return { error: new Error(data.error || 'Failed to send reset email') };
    }
    return { error: null };
  };

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();

    // Clear all per-user active team selections (multi-team support)
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key && key.startsWith('fluxpolo_active_team_id:')) {
          localStorage.removeItem(key);
        }
      }
    } catch {
      // ignore storage errors
    }

    // If session doesn't exist, manually clear local state
    // since onAuthStateChange won't fire for an already-invalid session
    if (error && (error.message?.includes('Session not found') || error.message === 'Auth session missing!')) {
      rememberSession(null);
      setUser(null);
      setSession(null);
      localStorage.removeItem(`sb-${import.meta.env.VITE_SUPABASE_PROJECT_ID}-auth-token`);
      return { error: null };
    }
    
    return { error };
  };

  const updatePassword = async (newPassword: string) => {
    const { data, error } = await supabase.auth.updateUser({
      password: newPassword
    });
    return { data, error };
  };

  return {
    user,
    session,
    loading,
    signInWithPassword,
    signUp,
    signInOrSignUp,
    signInWithGoogle,
    signInWithApple,
    resetPassword,
    updatePassword,
    signOut,
  };
}
