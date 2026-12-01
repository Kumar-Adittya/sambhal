import type { MetadataRoute } from "next";
import { SITE_URL } from "@/components/marketing/site-config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/portal", "/admin", "/api", "/billing", "/onboarding"] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
