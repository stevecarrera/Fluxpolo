import { useEffect, useState, useCallback } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useTeamAccess } from "@/hooks/useTeamAccess";
import { InstallPrompt } from "@/components/InstallPrompt";
import { SyncProvider } from "@/contexts/SyncContext";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { UpdatePrompt } from "@/components/UpdatePrompt";
import { SplashScreen } from "@/components/SplashScreen";
import { CanonicalSync } from "@/components/CanonicalSync";
import { AppLoadingScreen } from "@/components/AppLoadingScreen";
import { consumePendingGoogleSignIn, type SignInRouteState } from "@/lib/googleSignInRedirect";
import { supabase } from "@/integrations/supabase/client";
import Index from "./pages/Index";
import TeamStats from "./pages/TeamStats";
import Settings from "./pages/Settings";
import Auth from "./pages/Auth";
import AcceptInvite from "./pages/AcceptInvite";
import NotFound from "./pages/NotFound";
import Landing from "./pages/Landing";
import Privacy from "./pages/Privacy";
import Terms from "./pages/Terms";
import Admin from "./pages/Admin";
import AdminSeoPreview from "./pages/AdminSeoPreview";
import UserGuide from "./pages/UserGuide";
import PdfRedirect from "./pages/PdfRedirect";
import Learn from "./pages/Learn";
import LearnPost from "./pages/LearnPost";
import PrintableStatsSheet from "./pages/PrintableStatsSheet";


const queryClient = new QueryClient();

// These live for the whole page load, not per screen, so moving between app
// pages never replays the splash or blocks on checks that already passed.
let splashPlayed = false;
let invitationsCheckedFor: string | null = null;

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const { loading: teamLoading } = useTeamAccess();
  const navigate = useNavigate();
  const location = useLocation();
  const [checkingInvitations, setCheckingInvitations] = useState(true);
  const [showSplash, setShowSplash] = useState(() => !splashPlayed);

  // After signing out, the next sign-in gets the splash again.
  useEffect(() => {
    if (!authLoading && !user) splashPlayed = false;
  }, [authLoading, user]);

  // A Google sign-in that lands straight on an app page is finished here, so it
  // cannot redirect a later homepage visit.
  useEffect(() => {
    if (user) consumePendingGoogleSignIn();
  }, [user]);

  const handleSplashComplete = useCallback(() => {
    splashPlayed = true;
    setShowSplash(false);
  }, []);

  // Reset onboarding state if user ends up on auth page with incomplete onboarding
  useEffect(() => {
    if (location.pathname === '/app/auth') {
      const onboardingState = localStorage.getItem('fluxpolo_onboarding');
      if (onboardingState) {
        try {
          const parsed = JSON.parse(onboardingState);
          // If tour step is active (user went through welcome/team/players but stuck on tour), reset it
          if (!parsed.isComplete && parsed.hasSeenWelcome && parsed.hasAddedPlayers) {
            console.log("Resetting onboarding state due to auth redirect");
            localStorage.removeItem('fluxpolo_onboarding');
          }
        } catch (e) {
          console.error("Error parsing onboarding state:", e);
        }
      }
    }
  }, [location.pathname]);

  useEffect(() => {
    const checkInvitations = async () => {
      if (!user || authLoading) return;

      try {
        // Check pending invitations
        if (location.pathname !== "/app/invitations" && user.email) {
          const { data: invitations } = await supabase
            .from("team_invitations")
            .select("*")
            .eq("email", user.email)
            .eq("status", "pending");

          if (invitations && invitations.length > 0) {
            const validInvitations = invitations.filter((inv) => {
              if (!inv.expires_at) return true;
              return new Date(inv.expires_at) > new Date();
            });
            if (validInvitations.length > 0) {
              navigate("/app/invitations");
            }
          }
        }
      } catch (error) {
        console.error("Error checking invitations (possibly offline):", error);
        const cachedSession = localStorage.getItem(`sb-${import.meta.env.VITE_SUPABASE_PROJECT_ID}-auth-token`);
        if (!cachedSession) {
          navigate("/app/auth", { replace: true });
        }
      }
    };

    if (user && !authLoading) {
      const checkedUserId = user.id;
      checkInvitations().finally(() => {
        invitationsCheckedFor = checkedUserId;
        setCheckingInvitations(false);
      });
    } else {
      setCheckingInvitations(false);
    }
  }, [user, authLoading, navigate, location.pathname]);


  // Sign-in is resolved from the device, so this is only a blink. Show the
  // plain app background rather than the splash, because a signed-out visitor
  // goes straight to the sign-in page.
  if (authLoading) {
    return <AppLoadingScreen />;
  }

  if (!user) {
    // Only Google sign-in reads this; email sign-in is unchanged.
    const state: SignInRouteState = { googleReturnTo: location.pathname + location.search };
    return <Navigate to="/app/auth" replace state={state} />;
  }

  // The invitation check only holds the screen back the first time per user.
  const stillLoading =
    teamLoading || (checkingInvitations && invitationsCheckedFor !== user.id);

  // Allow users to access the app even without a team - they can create one in Settings.
  // One splash covers every loading step on the way in, then fades to the app.
  return (
    <>
      {stillLoading ? (
        <AppLoadingScreen />
      ) : (
        <>
          {children}
          <InstallPrompt />
        </>
      )}
      {showSplash && <SplashScreen ready={!stillLoading} onComplete={handleSplashComplete} />}
    </>
  );
}

const App = () => {
  // Handle offline/online status
  useEffect(() => {
    const handleOnline = () => {
      console.log('App is now online');
    };

    const handleOffline = () => {
      console.log('App is now offline');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <SyncProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <UpdatePrompt />
          <BrowserRouter>
            <CanonicalSync />
            <ErrorBoundary>
              <Routes>
                <Route path="/" element={<Landing />} />
                <Route path="/app/auth" element={<Auth />} />
                <Route
                  path="/app"
                  element={
                    <ProtectedRoute>
                      <Index />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/app/stats"
                  element={
                    <ProtectedRoute>
                      <TeamStats />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/app/settings"
                  element={
                    <ProtectedRoute>
                      <Settings />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/app/invitations"
                  element={
                    <ProtectedRoute>
                      <AcceptInvite />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/app/accept-invite/:invitationId"
                  element={<AcceptInvite />}
                />
                <Route path="/privacy" element={<Privacy />} />
                <Route path="/terms" element={<Terms />} />
                <Route path="/guide" element={<UserGuide />} />
                <Route path="/learn" element={<Learn />} />
                <Route path="/learn/:slug" element={<LearnPost />} />
                <Route path="/printable-water-polo-stats-sheet" element={<PrintableStatsSheet />} />
                <Route path="/pdf/:shortCode" element={<PdfRedirect />} />
                <Route
                  path="/app/admin"
                  element={
                    <ProtectedRoute>
                      <Admin />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/app/admin/seo/preview/:slug"
                  element={
                    <ProtectedRoute>
                      <AdminSeoPreview />
                    </ProtectedRoute>
                  }
                />
                {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                <Route path="*" element={<NotFound />} />
              </Routes>
            </ErrorBoundary>
          </BrowserRouter>
        </TooltipProvider>
      </SyncProvider>
    </QueryClientProvider>
  );
};

export default App;
