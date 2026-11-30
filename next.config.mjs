/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingIncludes: {
    "/api/predict": ["./data/2026_round*.csv"],
    "/api/chat": ["./data/2026_round*.csv"],
    "/compare/*": ["./data/*.csv", "./data/placement_fees.json"],
  },
};

export default nextConfig;
