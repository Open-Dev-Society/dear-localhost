/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  reactStrictMode: true,
  serverExternalPackages: ["better-sqlite3"],
  ...(process.env.WORKERS_BUILD === "1" ? {
    images: { unoptimized: true },
    outputFileTracingExcludes: {
      "*": [
        "node_modules/sharp/**",
        "node_modules/@img/**",
        "node_modules/better-sqlite3/**",
      ],
    },
    webpack(config) {
      // Workers always use Neon. The development SQLite addon requires native Node.
      config.resolve.alias["better-sqlite3$"] = false;
      config.resolve.alias["sharp$"] = false;
      return config;
    },
  } : {}),
  async redirects() {
    return [
      "/blog/introducing-kyber",
      "/blog/introducing-open-dispatch",
      "/blog/introducing-mergefinch",
    ].map((source) => ({
      source,
      destination: "/blog/introducing-dear-localhost",
      permanent: true,
    }));
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
