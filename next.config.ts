import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  typedRoutes: true,
  headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-store, max-age=0" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
      {
        source: "/downloads/LinkUp.apk",
        headers: [
          { key: "Content-Type", value: "application/vnd.android.package-archive" },
          { key: "Content-Disposition", value: 'attachment; filename="LinkUp.apk"' },
          { key: "Cache-Control", value: "public, max-age=300" },
        ],
      },
    ];
  },
  // The dev-mode route indicator floats over the page and lands in the Playwright
  // screenshots that serve as the Completion Report's evidence. Compile and runtime
  // errors are still surfaced without it.
  devIndicators: false,
  // Pin the build root to this project. Without it, Turbopack walks up and picks
  // up an unrelated package.json in the user's home directory, which sets the
  // wrong module format for every file here.
  turbopack: {
    root: path.resolve(import.meta.dirname),
  },
};

export default nextConfig;
