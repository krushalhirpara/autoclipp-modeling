import { initializeApp, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
const uid = process.argv[2];
if (
  !uid ||
  !process.env.FIREBASE_PROJECT_ID ||
  process.env.FIREBASE_AUTH_EMULATOR_HOST
)
  throw Error("Provide production configuration and verified UID");
const auth = getAuth(
  initializeApp({
    credential: cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
    }),
  }),
);
const user = await auth.getUser(uid);
if (!user.emailVerified || user.disabled)
  throw Error("Active verified user required");
await auth.setCustomUserClaims(uid, { ...user.customClaims, admin: true });
await auth.revokeRefreshTokens(uid);
console.log("Admin assigned. Sign in again.");
