/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  typedRoutes: true,
  turbopack: {
    root: process.cwd(),
  },
  async redirects() {
    return [{ source: '/hotels', destination: '/stays', permanent: true }];
  },
};

export default nextConfig;
