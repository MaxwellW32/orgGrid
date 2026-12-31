import Image from "next/image";
import Link from "next/link";
import { AiProvider } from "@/components/ai";
import { MenuLink } from "@/components/back-button";
import { Nav } from "@/components/nav";
import { ScopePicker } from "@/components/scope-picker";
import { SignOutButton } from "@/components/sign-out-button";
import { TourOffer } from "@/components/tour";
import { aiOn } from "@/lib/ai/engine";
import { APP_NAME, ROLE_LABEL } from "@/lib/constants";
import { getScope, pickerChoices } from "@/lib/dal/scope";
import { canPickScope, navGroups } from "@/lib/permissions";
import { requireViewer, signInKey } from "@/lib/viewer";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireViewer();
  const picks = canPickScope(viewer);
  const [scope, choices] = await Promise.all([getScope(viewer), picks ? pickerChoices(viewer) : null]);
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[264px_1fr]">
      <div className="peak-backdrop" aria-hidden />
      <TourOffer userId={viewer.userId} signIn={await signInKey()} />
      <Nav
        groups={navGroups(viewer)}
        brand={
          <MenuLink href="/home" className="inline-flex items-center gap-2">
            <Image src="/bluepeak-symbol.svg" alt="" width={24} height={24} unoptimized priority />
            <span className="h2">{APP_NAME}</span>
          </MenuLink>
        }
        pickers={choices ? <ScopePicker userId={viewer.userId} {...choices} value={{ clientId: scope.clientId, projectId: scope.projectId }} /> : null}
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
      <main className="mx-auto w-full max-w-7xl min-w-0 px-4 py-6 lg:px-8 lg:py-8">
        <AiProvider on={aiOn()}>{children}</AiProvider>
      </main>
    </div>
  );
}
