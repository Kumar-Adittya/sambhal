import type { MetadataRoute } from "next";
import { SITE_URL } from "@/components/marketing/site-config";

const PUBLIC_PAGES = [
  { path: "/", priority: 1 },
  { path: "/pricing", priority: 0.8 },
  { path: "/register", priority: 0.6 },
  { path: "/login", priority: 0.4 },
  { path: "/privacy", priority: 0.3 },
  { path: "/terms", priority: 0.3 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PAGES.map((p) => ({ url: `${SITE_URL}${p.path}`, priority: p.priority }));
}
