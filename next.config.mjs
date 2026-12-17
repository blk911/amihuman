/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["playwright", "playwright-core", "unpdf", "mammoth"],
  webpack: (config) => {
    config.resolve.alias = {
      ...(config.resolve.alias ?? {}),
      canvas: false,
      encoding: false,
    };
    return config;
  },
  env: {
    NEXT_PUBLIC_ADMIN_TOOLS_FEATURES: "member-video-preview-v1",
  },
  async redirects() {
    return [
      { source: "/admin/studio", destination: "/admin/discovery", permanent: false },
      { source: "/vmb/dashboard", destination: "/vmb/today", permanent: false },
      { source: "/admin/invites", destination: "/admin/invites/builder", permanent: false },
      { source: "/vmb/admin/templates", destination: "/admin/invites/builder", permanent: false },
      { source: "/admin/invites/templates", destination: "/admin/invites/builder", permanent: false },
      { source: "/admin/invites/offers", destination: "/admin/invites/library", permanent: false },
      { source: "/vmb/admin/offers", destination: "/admin/invites/library", permanent: false },
      { source: "/vmb/admin/services", destination: "/admin/invites/services", permanent: false },
    ];
  },
  experimental: {
    serverComponentsExternalPackages: ["playwright", "playwright-core", "unpdf", "mammoth"],
    instrumentationHook: false,
    /** Route handlers still follow platform limits; this raises Server Actions caps if used later. */
    serverActions: {
      bodySizeLimit: "80mb",
    },
    /** Keep large /public/uploads assets out of serverless traces (Vercel 300MB limit). */
    outputFileTracingExcludes: {
      "*": ["public/uploads/**"],
    },
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "images.pexels.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "cdn.pixabay.com",
        pathname: "/**",
      },
    ],
  },
};
export default nextConfig;
