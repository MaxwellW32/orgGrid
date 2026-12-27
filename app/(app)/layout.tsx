import Link from "next/link";
import { Nav } from "@/components/nav";
import { SignOutButton } from "@/components/sign-out-button";
import { APP_NAME, ROLE_LABEL } from "@/lib/constants";
import { navFor } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireViewer();
  return (
    <div className="min-h-screen md:grid md:grid-cols-[220px_1fr]">
      <Link href="/home" aria-label="Go to home" className="fixed left-4 top-4 z-50">
        <img src="/bluepeak-logo.svg" alt="Blue Peak" className="h-[20px] w-auto" />
      </Link>
      <aside className="border-b border-line bg-surface md:sticky md:top-0 md:h-screen md:border-r md:border-b-0">
        <div className="flex items-center justify-between gap-2 px-4 pb-3 pt-[34px] md:block">
          <Link href="/home" className="block">
            <div className="mt-[20px] text-lg font-bold">{APP_NAME}</div>
          </Link>
        </div>
        <Nav items={navFor(viewer)} />
        <div className="border-t border-line px-4 py-3 text-sm md:absolute md:inset-x-0 md:bottom-0">
          <Link href={`/people/${viewer.userId}`} className="block font-semibold hover:underline">
            {viewer.name}
          </Link>
          <div className="mb-2 text-xs text-muted">{ROLE_LABEL[viewer.role]}</div>
          <SignOutButton />
        </div>
      </aside>
      <main className="min-w-0 px-4 py-6 md:px-8">{children}</main>
    </div>
  );
}
