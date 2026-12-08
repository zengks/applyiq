import type { NextConfig } from "next";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));

/** Short commit SHA, resolved at build time (Vercel env first, then git, then 'dev'). */
function gitSha(): string {
  if (process.env.VERCEL_GIT_COMMIT_SHA) return process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7);
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return "dev";
  }
}

const isDev = process.env.NODE_ENV !== "production";
// The Vercel toolbar is injected on preview deployments only.
const toolbar = process.env.VERCEL_ENV === "preview" ? " https://vercel.live" : "";

// No nonces: they would force every page to render dynamically. Inline scripts stay
// allowed for Next's bootstrap; the rest still blocks framing, plugins and foreign fetches.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}${toolbar}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self' ${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""}${isDev ? " ws:" : ""}${toolbar}`,
  `frame-src 'self'${toolbar}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  // Bundling pdf.js pins its @napi-rs/canvas lookup to the build machine's path, so the
  // native module is missing at runtime on Vercel and DOMMatrix is undefined.
  serverExternalPackages: ["pdf-parse", "@napi-rs/canvas"],
  env: {
    NEXT_PUBLIC_APP_VERSION: pkg.version as string,
    NEXT_PUBLIC_GIT_SHA: gitSha(),
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
        ],
      },
      // API routes set their own policy where they return HTML (the sandboxed DOCX preview).
      { source: "/((?!api/).*)", headers: [{ key: "Content-Security-Policy", value: csp }] },
    ];
  },
};

export default nextConfig;
