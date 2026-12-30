import Image from "next/image";
import Link from "next/link";
import { Nav } from "@/components/nav";
import { SignOutButton } from "@/components/sign-out-button";
import { TourOffer } from "@/components/tour";
import { APP_NAME, ROLE_LABEL } from "@/lib/constants";
import { navGroups } from "@/lib/permissions";
import { requireViewer, signInKey } from "@/lib/viewer";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireViewer();
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[240px_1fr]">
      <div className="peak-backdrop" aria-hidden />
      <TourOffer userId={viewer.userId} signIn={await signInKey()} />
      <Nav
        groups={navGroups(viewer)}
        brand={
          <Link href="/home" className="inline-flex items-center gap-2">
            <Image src="/bluepeak-symbol.svg" alt="" width={24} height={24} unoptimized priority />
            <span className="h2">{APP_NAME}</span>
          </Link>
        }
        footer={
          <div className="border-t border-line px-5 py-4 text-sm">
            <Link href={`/people/${viewer.userId}`} className="block font-semibold hover:text-brand">
              {viewer.name}
            </Link>
            <div className="mb-3 text-xs text-muted">{ROLE_LABEL[viewer.role]}</div>
            <SignOutButton />
          </div>
        }
      />
      <main className="mx-auto w-full max-w-7xl min-w-0 px-4 py-6 lg:px-8 lg:py-8">{children}</main>
    </div>
  );
}
