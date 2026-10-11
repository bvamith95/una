import Image from "next/image";
import Link from "next/link";
import { ReactNode } from "react";

// The same logo-plus-home link on every screen after the landing page:
// dry-run participants said the inner pages had no name or logo and no way
// back to the start (docs/decisions.md item 26).
export function SiteHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="flex items-center justify-between gap-4">
      <Link href="/" aria-label="Una home" className="rounded-md">
        <Image src="/logo/una-wordmark.webp" alt="Una" width={72} height={22} />
      </Link>
      {children && <div className="flex items-center gap-4 text-sm print:hidden">{children}</div>}
    </header>
  );
}
