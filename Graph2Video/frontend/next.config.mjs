/** @type {import('next').NextConfig} */
export default {
  reactStrictMode: true,
  compress: false, // keeps NDJSON chunks unbuffered through the proxy
  experimental: { proxyTimeout: 600_000 }, // LLM graph extraction can exceed the 30s default
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${process.env.BACKEND_URL ?? "http://127.0.0.1:8000"}/api/:path*` }];
  },
};
