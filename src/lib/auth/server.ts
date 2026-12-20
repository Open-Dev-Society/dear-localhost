import { betterAuth } from "better-auth";
import { magicLink } from "better-auth/plugins/magic-link";
import { neonPool, closeNeon, onNeon, workerContext } from "@/db/pg/neon";
import nodemailer from "nodemailer";
import { getDb } from "@/db";
import { authFeatures, useBetterAuth } from "./config";

export function authOptions() {
  const {
    NEXT_PUBLIC_SITE_URL,
    BETTER_AUTH_SECRET,
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET,
    GITHUB_CLIENT_ID,
    GITHUB_CLIENT_SECRET,
  } = process.env;
  const flags = authFeatures();
  if (!useBetterAuth() || !flags.available)
    throw new Error("Configure Better Auth credentials and persistent storage first.");
  const origin = new URL(NEXT_PUBLIC_SITE_URL!);
  if (
    origin.protocol !== "https:" &&
    !["127.0.0.1", "localhost", "[::1]"].includes(origin.hostname)
  )
    throw new Error("Use HTTPS for hosted authentication.");
  const database = onNeon() ? neonPool() : getDb().sqlite;
  const trustedOrigins =
    origin.hostname === "localhost" || origin.hostname === "127.0.0.1"
      ? ["http://localhost:3000", "http://127.0.0.1:3000"]
      : [origin.origin];
  return {
    database,
    secret: BETTER_AUTH_SECRET!,
    baseURL: origin.origin,
    trustedOrigins,
    advanced: { disableOriginCheck: false, disableCSRFCheck: false },
    appName: "Dear Localhost",
    user: { modelName: "dl_user" },
    session: { modelName: "dl_session" },
    account: { modelName: "dl_account", accountLinking: { enabled: false } },
    verification: { modelName: "dl_verification" },
    emailAndPassword: { enabled: true, minPasswordLength: 8 },
    socialProviders: {
      ...(flags.google
        ? {
            google: {
              clientId: GOOGLE_CLIENT_ID!.trim(),
              clientSecret: GOOGLE_CLIENT_SECRET!.trim(),
            },
          }
        : {}),
      ...(flags.github
        ? {
            github: {
              clientId: GITHUB_CLIENT_ID!.trim(),
              clientSecret: GITHUB_CLIENT_SECRET!.trim(),
            },
          }
        : {}),
    },
    plugins: flags.magic
      ? [
          magicLink({
            storeToken: "hashed",
            async sendMagicLink({ email, url }) {
              const transport = nodemailer.createTransport({
                url: process.env.NEWSLETTER_SMTP_URL!,
                requireTLS: true,
                disableFileAccess: true,
                disableUrlAccess: true,
              });
              await transport.sendMail({
                from: process.env.NEWSLETTER_FROM,
                to: { name: "", address: email },
                subject: "Sign in to Dear Localhost",
                text:
                  "Use this link within five minutes to sign in to Dear Localhost. If you did not request it, ignore this email.\n\n" +
                  url,
              });
            },
          }),
        ]
      : [],
  };
}
function buildAuth() {
  return betterAuth(authOptions());
}
let instance: ReturnType<typeof buildAuth> | undefined;
const requestAuth = new WeakMap<object, ReturnType<typeof buildAuth>>();
export function getAuth() {
  const ctx = workerContext();
  if (ctx) {
    const auth = requestAuth.get(ctx) ?? buildAuth();
    requestAuth.set(ctx, auth);
    return auth;
  }
  return (instance ??= buildAuth());
}
export async function closeAuth() {
  await closeNeon();
  instance = undefined;
}
