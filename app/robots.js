export default function robots() {
  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL || "https://anchor.uiory.com"
  ).replace(/\/+$/, "");

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/pricing", "/docs", "/learn", "/login"],
        disallow: [
          "/api/",
          "/file/",
          "/dashboard",
          "/files",
          "/archive",
          "/settings",
          "/team",
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
