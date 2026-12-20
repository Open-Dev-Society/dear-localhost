import { authFeatures, useBetterAuth } from "@/lib/auth/config";
import { SITE_CONFIG } from "@/lib/constants";
import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { currentMember, localAccountsEnabled } from "@/lib/member";
import { isSafeInternalRedirect, isSupabaseConfigured } from "@/lib/supabase/config";
import { LoginClient } from "@/components/auth/LoginClient";
import { Brand } from "@/components/layout/Brand";
import "./login.css";

export const dynamic = "force-dynamic";
type Props = { searchParams: Promise<{ next?: string; error?: string; mode?: string }> };
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const query = await searchParams;
  return {
    title: query.mode === "signup" ? "Create an account" : "Sign in",
    description: `Sign in to ${SITE_CONFIG.name} to save stories, join discussions and connect a personal agent.`,
    robots: { index: false, follow: false },
  };
}
export default async function LoginPage({ searchParams }: Props) {
  const query = await searchParams;
  const requested = isSafeInternalRedirect(query.next);
  const nextPath = /^\/login(?:[/?#]|$)/.test(requested) ? "/" : requested;
  const local = (await localAccountsEnabled());
  const better = useBetterAuth(),
    features = authFeatures();
  const configured = better ? features.available : local || isSupabaseConfigured();
  if (configured && (await currentMember())) redirect(nextPath);
  const localHost = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(
    process.env.NEXT_PUBLIC_SITE_URL || "",
  );
  return (
    <div className="auth-shell">
      <div className="auth-panel">
        <Brand />
        <LoginClient
          better={better}
          providers={
            better
              ? features
              : {
                  google: isSupabaseConfigured(),
                  github: isSupabaseConfigured(),
                  magic: isSupabaseConfigured(),
                }
          }
          local={local}
          showProviderSetup={process.env.NODE_ENV === "development" || localHost}
          configured={configured}
          signup={query.mode === "signup"}
          nextPath={nextPath}
          initialError={query.error}
        />
      </div>
      <aside className="auth-print" aria-label="About The Friday Merge">
        <div className="auth-art">
          <Image priority src="/dispatch/desk.svg" alt="" width={640} height={472} />
          <p className="auth-kicker">
            Every Friday <span /> Open Dev Society
          </p>
          <h2>
            The Friday <em>Merge</em>
            <span>.</span>
          </h2>
          <p>The week’s AI and software releases, explained for developers who want the details.</p>
        </div>
      </aside>
    </div>
  );
}
