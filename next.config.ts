import type { NextConfig } from "next";

/** Item photos are served from the R2 bucket's public URL (see lib/core/r2.ts). */
function photoPatterns(): URL[] {
  const base = process.env.R2_PUBLIC_BASE_URL;
  if (!base) return [];
  return [new URL("items/**", `${base.replace(/\/+$/, "")}/`)];
}

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    remotePatterns: photoPatterns(),
  },
  experimental: {
    serverActions: {
      // Item photos are up to 4 MB (lib/items/item-photo.ts). The extra room lets a slightly
      // larger file reach the server's own check, which explains the limit to the owner.
      bodySizeLimit: "5mb",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    // Visitors to the bare domain get the public price page.
    return [{ source: "/", destination: "/prices", permanent: false }];
  },
};

export default nextConfig;
