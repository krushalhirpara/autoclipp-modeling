"use client";
import { useState } from "react";
import Link from "next/link";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  confirmPasswordReset,
  applyActionCode,
} from "firebase/auth";
import { api, client, message } from "@/lib/client";
import { Button } from "./ui/button";
export async function logout() {
  await api("auth/logout", {});
  try {
    await signOut(client());
  } finally {
    location.replace(new URL("/login", location.origin));
  }
}
export default function Auth({
  page,
  code = "",
  mode = "",
}: {
  page: string;
  code?: string;
  mode?: string;
}) {
  const [msg, say] = useState(""),
    [busy, set] = useState(false);
  const forgot = page === "forgot-password",
    signup = page === "signup",
    reset = mode === "resetPassword",
    verify = mode === "verifyEmail";
  async function run(form?: FormData) {
    set(true);
    say("");
    try {
      const auth = client(),
        email = String(form?.get("email") || "").trim(),
        password = String(form?.get("password") || "");
      if (verify) {
        await applyActionCode(auth, code);
        return say("Email verified. Sign in again to activate credits.");
      }
      if (reset) {
        await confirmPasswordReset(auth, code, password);
        return say("Password changed. Sign in with your new password.");
      }
      if (forgot) {
        await sendPasswordResetEmail(auth, email);
        return say("Check your inbox for the reset link.");
      }
      const { user } = await (!form
        ? signInWithPopup(auth, new GoogleAuthProvider())
        : signup
          ? createUserWithEmailAndPassword(auth, email, password)
          : signInWithEmailAndPassword(auth, email, password));
      await api("auth/session", { token: await user.getIdToken(true) });
      if (signup) await sendEmailVerification(user);
      location.replace(new URL("/dashboard", location.origin));
    } catch (e) {
      say(message(e));
    } finally {
      set(false);
    }
  }
  return (
    <div className="panel max-w-lg">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(new FormData(e.currentTarget));
        }}
      >
        <fieldset disabled={busy}>
          {!verify && !reset && (
            <label>
              Email
              <input name="email" type="email" required />
            </label>
          )}
          {!verify && (!forgot || reset) && (
            <label>
              Password
              <input name="password" minLength={6} type="password" required />
            </label>
          )}
          <Button>
            {verify
              ? "Verify email"
              : reset
                ? "Set new password"
                : forgot
                  ? "Send reset link"
                  : signup
                    ? "Sign up"
                    : "Login"}
          </Button>
          {!forgot && !code && (
            <Button
              className="mt-3"
              variant="outline"
              type="button"
              onClick={() => run()}
            >
              Continue with Google
            </Button>
          )}
        </fieldset>
      </form>
      <p role="status">{busy ? "Please wait…" : msg}</p>
      <div className="row">
        <Link href="/login">Login</Link>
        <Link href="/signup">Sign up</Link>
        <Link href="/forgot-password">Forgot password</Link>
      </div>
    </div>
  );
}
