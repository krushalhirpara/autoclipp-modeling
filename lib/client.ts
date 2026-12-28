"use client";
import { getApps, initializeApp } from "firebase/app";
import { getAuth, connectAuthEmulator } from "firebase/auth";
export function client() {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!apiKey || !projectId) throw Error("Firebase configuration required");
  const first = !getApps().length;
  const auth = getAuth(
    getApps()[0] ??
      initializeApp({
        apiKey,
        projectId,
        authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
        appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
        messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
        measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
      }),
  );
  if (
    first &&
    projectId.startsWith("demo-") &&
    location.hostname === "localhost"
  )
    connectAuthEmulator(auth, "http://127.0.0.1:9099");
  return auth;
}
export async function api(
  path: string,
  data?: unknown,
  method = data ? "POST" : "GET",
) {
  const r = await fetch("/api/" + path, {
    method,
    headers: { "Content-Type": "application/json", "X-AutoClipp": "1" },
    body: JSON.stringify(data),
    cache: "no-store",
  });
  const json = await r.json();
  if (!r.ok) throw Error(json.error);
  return json.data;
}
export function message(e: unknown) {
  return e instanceof Error ? e.message : "Request failed";
}
