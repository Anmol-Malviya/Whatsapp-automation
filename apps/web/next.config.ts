import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@adhritverse/types', '@adhritverse/shared'],
};

export default nextConfig;
