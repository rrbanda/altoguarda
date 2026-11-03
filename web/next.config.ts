import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // cacheComponents + partialPrefetching caused repeated RSC /discover
  // fetches under Turbopack (page flash + "✓ Compiled" spam). Re-enable
  // after Next/Turbopack stabilizes this path.
  cacheComponents: false,
  partialPrefetching: false,
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "avatars.githubusercontent.com" },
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

export default nextConfig;
