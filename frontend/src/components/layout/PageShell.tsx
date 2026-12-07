import type { ReactNode } from 'react';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { MagicBentoGroup } from '@/components/reactbits/MagicBento';

interface PageShellProps {
  children: ReactNode;
  hideFooter?: boolean;
}

export function PageShell({ children, hideFooter = false }: PageShellProps) {
  return (
    <div className="r1-public flex min-h-screen flex-col bg-[var(--bg)] text-[var(--text)]">
      <SiteHeader />
      <main className="flex-1">
        <MagicBentoGroup>{children}</MagicBentoGroup>
      </main>
      {!hideFooter && <SiteFooter />}
    </div>
  );
}
