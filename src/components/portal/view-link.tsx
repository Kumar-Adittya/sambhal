import Link from "next/link";
import { Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function ViewLink({
  href,
  label = "View",
  external = false,
  className,
}: {
  href: string;
  label?: string;
  external?: boolean;
  className?: string;
}) {
  return (
    <Button asChild size="sm" variant="ghost" className={cn("h-8 w-8 p-0", className)}>
      <Link
        href={href}
        target={external ? "_blank" : undefined}
        rel={external ? "noreferrer" : undefined}
        aria-label={label}
        title={label}
      >
        <Eye className="h-4 w-4" />
      </Link>
    </Button>
  );
}
