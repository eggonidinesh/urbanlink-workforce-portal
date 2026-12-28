import { existsSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";

const hasLogo = existsSync(
  join(process.cwd(), "public", "brand", "urbanlink-logo.png"),
);

const nextConfig: NextConfig = {
  // Resolved when the app starts or builds. Without the file, the sidebar
  // shows the company name as text.
  env: { NEXT_PUBLIC_HAS_LOGO: hasLogo ? "true" : "false" },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
