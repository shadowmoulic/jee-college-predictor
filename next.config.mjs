/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingIncludes: {
    "/api/predict": ["./data/2026_round*.csv"],
    "/api/chat": ["./data/2026_round*.csv"],
  },
};

export default nextConfig;
