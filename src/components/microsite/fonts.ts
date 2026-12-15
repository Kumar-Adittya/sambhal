import { Fraunces } from "next/font/google";

/**
 * Fraunces, the approved serif for dealer microsites only. Loaded with next/font so it is self-hosted
 * and actually applied (the old CSS @import was dropped by the build, so headings fell back to Georgia).
 */
export const fraunces = Fraunces({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-fraunces",
  display: "swap",
});
