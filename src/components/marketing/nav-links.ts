export type NavLink = {
  href: string;
  label: string;
  /** When "demo", the control opens the Book a demo form instead of navigating. */
  action?: "link" | "demo";
};

export const NAV_LINKS: NavLink[] = [
  { href: "#product", label: "Product" },
  { href: "#platform", label: "Platform" },
  { href: "#solutions", label: "Solutions" },
  { href: "#resources", label: "Resources" },
  { href: "#pricing", label: "Pricing", action: "demo" },
];
