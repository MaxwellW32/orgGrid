import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// CSP without nonces (no fully dynamic rendering needed for it); 'unsafe-inline' covers Next's inline scripts.
// img-src allows https anywhere because profile pictures can come from Google.
const contentSecurityPolicy = `
  default-src 'self';
  script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""};
  style-src 'self' 'unsafe-inline';
  img-src 'self' blob: data: https:;
  font-src 'self';
  connect-src 'self';
  object-src 'none';
  base-uri 'self';
  form-action 'self';
  frame-ancestors 'none';
  ${isDev ? "" : "upgrade-insecure-requests;"}
`
  .replace(/\s{2,}/g, " ")
  .trim();

// A server deploy builds each commit in its own folder (scripts/deploy/release.sh) and names it; the static files
// of every live build are served from one shared folder under /planhr-assets, so a page from the previous build
// still loads its scripts during the switch.
const releaseId = process.env.PLANHR_RELEASE_ID;
const nextConfig: NextConfig = {
  ...(releaseId ? { deploymentId: releaseId, generateBuildId: async () => releaseId, assetPrefix: "/planhr-assets" } : {}),
  // They read Word and PDF files on the server (lib/sow-text.ts) and don't survive being bundled.
  serverExternalPackages: ["mammoth", "unpdf"],
  // Development only: a page once opened stays compiled. Compiling it again reloads every open page, which loses what
  // someone is waiting for (two people signed in side by side, one asking AI for something).
  onDemandEntries: { maxInactiveAge: 4 * 60 * 60 * 1000, pagesBufferLength: 100 },
  experimental: {
    // A SOW upload is up to 10 MB (LIMITS.sowBytes); nginx allows 15 MB (scripts/deploy/server-setup.sh).
    serverActions: { bodySizeLimit: "12mb" },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
