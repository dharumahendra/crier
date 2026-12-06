import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // @crier/core ships TypeScript source from the workspace.
  transpilePackages: ["@crier/core"],
  reactStrictMode: true,
  webpack(config, { isServer }) {
    if (!isServer) {
      // Anchor's browser bundle references fs/path only in NodeWallet, never called in the browser.
      config.resolve.fallback = { ...config.resolve.fallback, fs: false, path: false, os: false };
    }
    return config;
  },
};

export default nextConfig;
