const sponsorOrigins = [
  process.env.NEXT_PUBLIC_AD_RAIL_URL,
  process.env.NEXT_PUBLIC_AD_BANNER_URL,
  process.env.NEXT_PUBLIC_AD_URL,
].flatMap((value) =>
  value?.startsWith("https://") ? [new URL(value).origin] : [],
);

function securityHeaders(analytics = false) {
  const policy = [
    "default-src 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    "form-action 'self'",
    "frame-ancestors " + (analytics ? "'self'" : "'none'"),
    "frame-src 'self' " + sponsorOrigins.join(" "),
    "img-src 'self' data: blob:" +
      (analytics
        ? " https://*.google-analytics.com https://*.googletagmanager.com"
        : ""),
    "style-src 'self' 'unsafe-inline'",
    // Next injects inline hydration scripts on statically rendered pages.
    "script-src 'self' 'unsafe-inline'" +
      (analytics ? " https://www.googletagmanager.com" : ""),
    "connect-src 'self'" +
      (analytics
        ? " https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com"
        : ""),
  ].join("; ");
  return [
    { key: "Content-Security-Policy", value: policy },
    { key: "X-Frame-Options", value: analytics ? "SAMEORIGIN" : "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "no-referrer" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=()",
    },
  ];
}

export default {
  ...(process.env.WHENLY_STANDALONE === "1" ? { output: "standalone" } : {}),
  devIndicators: false,
  poweredByHeader: false,
  async headers() {
    if (process.env.NODE_ENV !== "production") return [];
    return [
      { source: "/:path*", headers: securityHeaders() },
      { source: "/traffic.html", headers: securityHeaders(true) },
    ];
  },
  async rewrites() {
    if (process.env.VERCEL === "1") return [];
    return [
      {
        source: "/api/:path*",
        destination:
          (process.env.API_ORIGIN || "http://127.0.0.1:8317") + "/api/:path*",
      },
    ];
  },
};
