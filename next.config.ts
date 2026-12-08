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

const nextConfig: NextConfig = {
  // Bundling pdf.js pins its @napi-rs/canvas lookup to the build machine's path, so the
  // native module is missing at runtime on Vercel and DOMMatrix is undefined.
  serverExternalPackages: ["pdf-parse", "@napi-rs/canvas"],
  env: {
    NEXT_PUBLIC_APP_VERSION: pkg.version as string,
    NEXT_PUBLIC_GIT_SHA: gitSha(),
  },
};

export default nextConfig;
