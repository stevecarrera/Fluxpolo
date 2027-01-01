import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PENDING_GOOGLE_SIGN_IN_KEY,
  REDIRECT_AFTER_LOGIN_KEY,
  readPendingGoogleSignIn,
  startPendingGoogleSignIn,
} from "@/lib/googleSignInRedirect";

type FakeSession = { user: { id: string; email: string } } | null;
const mocks = vi.hoisted(() => ({
  session: null as unknown,
  listeners: new Set<(event: string, session: unknown) => void>(),
  signInWithOAuth: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: mocks.session } }),
      onAuthStateChange: (listener: (event: string, session: unknown) => void) => {
        mocks.listeners.add(listener);
        return { data: { subscription: { unsubscribe: () => mocks.listeners.delete(listener) } } };
      },
      signInWithPassword: async () => ({ data: {}, error: null }),
      signOut: async () => ({ error: null }),
    },
  },
}));
vi.mock("@/integrations/lovable/index", () => ({
  lovable: { auth: { signInWithOAuth: mocks.signInWithOAuth } },
}));
vi.mock("@/components/landing/DeviceShowcase", () => ({ default: () => <div>Device showcase</div> }));

const signedIn: FakeSession = { user: { id: "coach", email: "coach@example.com" } };
const setSession = (session: FakeSession) => {
  mocks.session = session;
  mocks.listeners.forEach((listener) => listener("SIGNED_IN", session));
};

function Where() {
  const { pathname, search, hash } = useLocation();
  return <output data-testid="where">{pathname + search + hash}</output>;
}

async function open(path: string, state: unknown = null) {
  window.history.replaceState({ usr: state, key: "start" }, "", path);
  // A fresh copy for each test, as after a full page load.
  vi.resetModules();
  const { default: Landing } = await import("./Landing");
  const { default: Auth } = await import("./Auth");
  render(
    <BrowserRouter>
      <Where />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/app/auth" element={<Auth />} />
        <Route path="*" element={<div>App page</div>} />
      </Routes>
    </BrowserRouter>,
  );
}
const where = () => screen.getByTestId("where").textContent;
const google = () => screen.findByRole("button", { name: "Continue with Google" });
const apple = () => screen.findByRole("button", { name: "Continue with Apple" });

// Landing and Auth must share one router copy with this file.
vi.mock("react-router-dom", async (original) => {
  const key = "__router_for_test__";
  const store = globalThis as unknown as Record<string, unknown>;
  return (store[key] ??= await original());
});
vi.mock("react", async (original) => {
  const key = "__react_for_test__";
  const store = globalThis as unknown as Record<string, unknown>;
  return (store[key] ??= await original());
});

beforeEach(() => {
  sessionStorage.clear();
  mocks.session = null;
  mocks.listeners.clear();
  mocks.signInWithOAuth.mockReset();
});
afterEach(cleanup);

describe("homepage", () => {
  it("keeps a signed-in coach on the homepage when no Google sign-in is pending", async () => {
    mocks.session = signedIn;
    sessionStorage.setItem(REDIRECT_AFTER_LOGIN_KEY, "/app/accept-invite/abc");
    await open("/");
    expect(await screen.findByText("Welcome back!")).toBeInTheDocument();
    expect(where()).toBe("/");
    expect(sessionStorage.getItem(REDIRECT_AFTER_LOGIN_KEY)).toBe("/app/accept-invite/abc");
  });

  it("sends a returning Google sign-in to the app and drops the hash", async () => {
    startPendingGoogleSignIn();
    mocks.session = signedIn;
    await open("/#");
    await waitFor(() => expect(where()).toBe("/app"));
    expect(window.location.href).toBe(`${window.location.origin}/app`);
    expect(sessionStorage.getItem(PENDING_GOOGLE_SIGN_IN_KEY)).toBeNull();
  });

  it("waits for a session that appears later, then opens the invite", async () => {
    sessionStorage.setItem(REDIRECT_AFTER_LOGIN_KEY, "/app/accept-invite/abc");
    startPendingGoogleSignIn();
    await open("/");
    expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(where()).toBe("/");
    act(() => setSession(signedIn));
    await waitFor(() => expect(where()).toBe("/app/accept-invite/abc"));
    expect(sessionStorage.getItem(REDIRECT_AFTER_LOGIN_KEY)).toBeNull();
  });

  it("clears the pending sign-in when Google returns an error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    startPendingGoogleSignIn();
    mocks.session = signedIn;
    await open("/#error=access_denied");
    await waitFor(() => expect(sessionStorage.getItem(PENDING_GOOGLE_SIGN_IN_KEY)).toBeNull());
    expect(where()).not.toBe("/app");
  });
});

describe("sign-in page", () => {
  it("offers Google, Apple, and email", async () => {
    await open("/app/auth");
    expect(await google()).toBeInTheDocument();
    expect(await apple()).toBeInTheDocument();
    expect(screen.getByText("Or continue with email")).toBeInTheDocument();
  });

  it("remembers the protected page before leaving for Google", async () => {
    mocks.signInWithOAuth.mockResolvedValue({ error: null, redirected: true });
    await open("/app/auth", { googleReturnTo: "/app/stats?game=1" });
    fireEvent.click(await google());
    await waitFor(() => expect(mocks.signInWithOAuth).toHaveBeenCalled());
    expect(readPendingGoogleSignIn()).toBe("/app/stats?game=1");
  });

  it("finishes a popup sign-in on the page the coach came from", async () => {
    mocks.signInWithOAuth.mockImplementation(async () => {
      act(() => setSession(signedIn));
      return { error: null, redirected: false };
    });
    await open("/app/auth", { googleReturnTo: "/app/stats" });
    fireEvent.click(await google());
    await waitFor(() => expect(where()).toBe("/app/stats"));
    expect(sessionStorage.getItem(PENDING_GOOGLE_SIGN_IN_KEY)).toBeNull();
  });

  it.each(["returned", "thrown"])("clears the pending sign-in after a %s failure", async (kind) => {
    const error = new Error("Sign in was cancelled");
    if (kind === "returned") mocks.signInWithOAuth.mockResolvedValue({ error });
    else mocks.signInWithOAuth.mockRejectedValue(error);
    await open("/app/auth");
    fireEvent.click(await google());
    await waitFor(() => expect(mocks.signInWithOAuth).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByRole("button", { name: "Continue with Google" })).toBeEnabled());
    expect(sessionStorage.getItem(PENDING_GOOGLE_SIGN_IN_KEY)).toBeNull();
  });

  it("clears an abandoned sign-in when opened signed out", async () => {
    startPendingGoogleSignIn();
    await open("/app/auth");
    await google();
    expect(sessionStorage.getItem(PENDING_GOOGLE_SIGN_IN_KEY)).toBeNull();
  });

  it("still sends email sign-in to /app, not to the remembered page", async () => {
    await open("/app/auth", { googleReturnTo: "/app/stats" });
    await google();
    act(() => setSession(signedIn));
    await waitFor(() => expect(where()).toBe("/app"));
  });
});

describe("Apple sign-in", () => {
  it("returns to /app after a popup sign-in", async () => {
    mocks.signInWithOAuth.mockImplementation(async () => {
      act(() => setSession(signedIn));
      return { error: null, redirected: false };
    });
    await open("/app/auth");
    fireEvent.click(await apple());
    await waitFor(() => expect(where()).toBe("/app"));
    expect(mocks.signInWithOAuth).toHaveBeenCalledWith("apple", {
      redirect_uri: window.location.origin,
    });
    expect(sessionStorage.getItem(PENDING_GOOGLE_SIGN_IN_KEY)).toBeNull();
  });

  it("returns to an invite link after a popup sign-in", async () => {
    sessionStorage.setItem(REDIRECT_AFTER_LOGIN_KEY, "/app/accept-invite/abc");
    mocks.signInWithOAuth.mockImplementation(async () => {
      act(() => setSession(signedIn));
      return { error: null, redirected: false };
    });
    await open("/app/auth");
    fireEvent.click(await apple());
    await waitFor(() => expect(where()).toBe("/app/accept-invite/abc"));
    expect(sessionStorage.getItem(PENDING_GOOGLE_SIGN_IN_KEY)).toBeNull();
    expect(sessionStorage.getItem(REDIRECT_AFTER_LOGIN_KEY)).toBeNull();
  });

  it.each(["returned", "thrown"])("clears the pending sign-in after a %s Apple failure", async (kind) => {
    const error = new Error("Sign in was cancelled");
    if (kind === "returned") mocks.signInWithOAuth.mockResolvedValue({ error });
    else mocks.signInWithOAuth.mockRejectedValue(error);
    await open("/app/auth");
    fireEvent.click(await apple());
    await waitFor(() => expect(mocks.signInWithOAuth).toHaveBeenCalledWith("apple", {
      redirect_uri: window.location.origin,
    }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Continue with Apple" })).toBeEnabled());
    expect(sessionStorage.getItem(PENDING_GOOGLE_SIGN_IN_KEY)).toBeNull();
  });
});
