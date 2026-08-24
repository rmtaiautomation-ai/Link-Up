import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  typedRoutes: true,
  // Pin the build root to this project. Without it, Turbopack walks up and picks
  // up an unrelated package.json in the user's home directory, which sets the
  // wrong module format for every file here.
  turbopack: {
    root: path.resolve(import.meta.dirname),
  },
};

export default nextConfig;
