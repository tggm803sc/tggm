/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: 'standalone',
  poweredByHeader: false,
  async rewrites() {
    return [
      { source: '/video-ai', destination: '/api/video-ai' },
      { source: '/video-ai/:path*', destination: '/api/video-ai/:path*' },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.steamstatic.com',
      },
    ],
  },
};

export default nextConfig;
