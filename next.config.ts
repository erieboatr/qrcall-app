import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  async redirects() {
    return [
      {
        source: '/tech-signup/privacy',
        destination: '/privacy',
        permanent: true,
      },
      {
        source: '/tech-signup/terms',
        destination: '/terms',
        permanent: true,
      },
      // /tech-signup keeps ?plant= (it used to drop it and quietly sign people up at the demo plant).
      {
        source: '/tech-signup',
        destination: '/tech-signup/sms',
        permanent: false,
      },
      // The old /plant-admin page was a stale copy of /<plant>/admin. Send it there.
      {
        source: '/plant-admin',
        has: [{ type: 'query', key: 'plant', value: '(?<plant>[A-Za-z0-9][A-Za-z0-9_.-]*)' }],
        destination: '/:plant/admin',
        permanent: false,
      },
      {
        source: '/plant-admin',
        destination: '/ppi/admin',
        permanent: false,
      },
    ]
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
