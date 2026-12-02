import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: { serverActions: { bodySizeLimit: "15mb" } }, // デモ: 圧縮済み写真をフォーム送信(本番はStorageへ直接アップロード)
  serverExternalPackages: ["@react-pdf/renderer"],
  outputFileTracingIncludes: { "/api/documents/[id]/pdf": ["./src/assets/fonts/**"], "/api/invoices/[id]/pdf": ["./src/assets/fonts/**"], "/api/statements/[id]/pdf": ["./src/assets/fonts/**"] },
  /* config options here */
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
