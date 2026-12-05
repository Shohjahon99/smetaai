/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    serverComponentsExternalPackages: ["exceljs", "@prisma/client"],
    serverActions: { bodySizeLimit: "30mb" },
  },
};
export default nextConfig;
