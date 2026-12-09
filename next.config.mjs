/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  experimental: {
    serverComponentsExternalPackages: ['@prisma/client', 'prisma'],
    outputFileTracingIncludes: {
      '/api/**/*': ['./prisma/template.sqlite'],
      '/*': ['./prisma/template.sqlite'],
    },
  },
};

export default nextConfig;
