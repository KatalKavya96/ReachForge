import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // CI runs `npm run typecheck` before image builds. Skipping the duplicate
  // Docker-stage check keeps Alpine builds within modest container memory.
  typescript: { ignoreBuildErrors: process.env.DOCKER_BUILD === "true" },
};

export default nextConfig;
