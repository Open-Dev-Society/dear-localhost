// Only server code may decide which identity store owns this deployment.
export function useBetterAuth() {
  return (
    Boolean(process.env.NEON_DATABASE_URL?.trim()) || process.env.AUTH_PROVIDER === "better-auth"
  );
}
export function authFeatures() {
  const env = process.env;
  const available = Boolean(
    env.BETTER_AUTH_SECRET &&
      env.BETTER_AUTH_SECRET.trim().length >= 32 &&
      env.NEXT_PUBLIC_SITE_URL &&
      (env.NEON_DATABASE_URL?.trim() || process.env.NODE_ENV !== "production" || env.DATABASE_PATH),
  );
  return {
    available,
    google: available && Boolean(env.GOOGLE_CLIENT_ID?.trim() && env.GOOGLE_CLIENT_SECRET?.trim()),
    github: available && Boolean(env.GITHUB_CLIENT_ID?.trim() && env.GITHUB_CLIENT_SECRET?.trim()),
    magic: available && Boolean(env.NEWSLETTER_SMTP_URL?.trim() && env.NEWSLETTER_FROM?.trim()),
  };
}
