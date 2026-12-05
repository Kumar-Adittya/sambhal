import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  // Serverless functions need SQL migrations (and PGlite assets) when
  // DATABASE_URL is missing/unreachable and we fall back to in-memory demo DB.
  outputFileTracingIncludes: {
    "/*": ["./migrations/**/*.sql", "./node_modules/@electric-sql/pglite/**/*"],
    "/api/*": ["./migrations/**/*.sql", "./node_modules/@electric-sql/pglite/**/*"],
    "/login": ["./migrations/**/*.sql", "./node_modules/@electric-sql/pglite/**/*"],
    "/portal/*": ["./migrations/**/*.sql", "./node_modules/@electric-sql/pglite/**/*"],
    "/admin/*": ["./migrations/**/*.sql", "./node_modules/@electric-sql/pglite/**/*"],
    "/site/*": ["./migrations/**/*.sql", "./node_modules/@electric-sql/pglite/**/*"],
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "**.supabase.co" },
    ],
  },
};

export default nextConfig;
