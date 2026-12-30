import { execFileSync } from "node:child_process";
import path from "node:path";
import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

function apiImagePattern() {
  const origin =
    process.env.NEXT_PUBLIC_API_ORIGIN ||
    process.env.API_ORIGIN ||
    "https://taxi-software.onrender.com";
  try {
    const url = new URL(origin);
    return {
      protocol: url.protocol.replace(":", "") as "http" | "https",
      hostname: url.hostname,
      ...(url.port ? { port: url.port } : {}),
      pathname: "/uploads/**" as const,
    };
  } catch {
    return {
      protocol: "https" as const,
      hostname: "taxi-software.onrender.com",
      pathname: "/uploads/**" as const,
    };
  }
}

const nextConfig: NextConfig = {
  images: {
    formats: ["image/avif", "image/webp"],
    qualities: [75, 90],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
      apiImagePattern(),
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default function config(phase: string): NextConfig {
  if (phase === PHASE_PRODUCTION_BUILD) {
    // Refresh static page update times before the sitemap is bundled.
    execFileSync(process.execPath, [path.join(process.cwd(), "scripts", "sitemap-pages.mjs")], {
      stdio: "inherit",
    });
  }
  return nextConfig;
}
