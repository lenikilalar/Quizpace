import os from 'node:os';
import type { NextConfig } from 'next';

function getLocalNetworkHostnames(): string[] {
  const hosts = new Set<string>(['localhost', '127.0.0.1']);
  const interfaces = os.networkInterfaces();
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.family === 'IPv4' && !entry.internal) {
        hosts.add(entry.address);
      }
    }
  }
  return Array.from(hosts);
}

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  allowedDevOrigins: [
    ...getLocalNetworkHostnames(),
    '*.ngrok-free.app',
    '*.ngrok.io',
    '*.trycloudflare.com',
  ],
};

export default nextConfig;
