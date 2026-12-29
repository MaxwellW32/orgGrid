import Image from "next/image";
import Link from "next/link";
import { Nav } from "@/components/nav";
import { SignOutButton } from "@/components/sign-out-button";
import { Tour } from "@/components/tour";
import { APP_NAME, COMPANY_NAME, ROLE_LABEL } from "@/lib/constants";
import { navGroups } from "@/lib/permissions";
import { tourFor } from "@/lib/tour";
import { requireViewer } from "@/lib/viewer";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireViewer();
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[240px_1fr]">
      <Nav
        groups={navGroups(viewer)}
        brand={
          <Link href="/home" className="flex items-center gap-3 lg:block">
            <Image src="/bluepeak-logo.svg" alt={COMPANY_NAME} width={121} height={24} unoptimized priority />
            <span className="font-heading font-semibold lg:mt-2 lg:block">{APP_NAME}</span>
          </Link>
        }
        footer={
          <div className="border-t border-line px-5 py-4 text-sm">
            <Link href={`/people/${viewer.userId}`} className="block font-semibold hover:text-brand">
              {viewer.name}
            </Link>
            <div className="mb-3 text-xs text-muted">{ROLE_LABEL[viewer.role]}</div>
            <div className="flex flex-wrap items-center gap-2">
              <SignOutButton />
              <Tour key={viewer.userId} userId={viewer.userId} steps={tourFor(viewer)} />
            </div>
          </div>
        }
      />
      <main className="mx-auto w-full max-w-7xl min-w-0 px-4 py-6 lg:px-8 lg:py-8">{children}</main>
    </div>
  );
}
