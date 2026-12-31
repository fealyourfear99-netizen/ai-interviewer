import { TermsLink } from '@/components/layout/PrivacyLink';
import { SectionLink } from './SectionLink';
import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, Moon, Sun, X } from 'lucide-react';

import { useTheme } from '@/hooks/useTheme';
import { useAuth } from '@/contexts/AuthContext';
import { Brand } from './Brand';
import { useSitePages } from '@/lib/siteConfig';
import { isSafeUrl } from '@/lib/sanitizeHtml';

const NAV_LINKS = [
  { label: 'How it works', to: '/', section: 'how-it-works' },
  { label: 'Sample interview', to: '/', section: 'inside-interview' },
  { label: 'Pricing', to: '/pricing' },
  { label: 'About us', to: '/about' },
  { label: 'Join interview', to: '/interview' },
  { label: 'My reports', to: '/portal/profile' },
];

export function SiteHeader() {
  const { isDark, toggleTheme } = useTheme();
  const { isAuthenticated } = useAuth();
  const accountPath = isAuthenticated ? '/app' : '/signin';
  const accountLabel = isAuthenticated ? 'Workspace' : 'Sign in';
  const sitePages = useSitePages();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const customHeaderLinks = sitePages
    .filter((p) => p.placement === 'header' || p.placement === 'both')
    .slice(0, 3)
    .map((p) => {
      const externalOnly = Boolean(
        p.link_url &&
        !p.has_content &&
        isSafeUrl(p.link_url, true, false) &&
        /^https?:\/\//i.test(p.link_url),
      );
      return externalOnly
        ? { label: p.title, to: '', href: p.link_url }
        : { label: p.title, to: `/p/${encodeURIComponent(p.slug)}`, href: undefined };
    });

  const allNavItems = [
    ...NAV_LINKS.map((item) => ({
      label: item.label,
      section: item.section,
      to: item.to,
      href: undefined as string | undefined,
    })),
    ...customHeaderLinks.map((item) => ({ ...item, section: undefined })),
  ];

  const menuOnly = customHeaderLinks.length > 0;
  return (
    <header
      className="fh-site-header sticky top-0 z-40 border-b"
      style={{
        backgroundColor: 'var(--bg)',
        borderColor: 'var(--border)',
      }}
    >
      <div className="r1-container flex h-[68px] items-center justify-between gap-4">
        {/* Brand */}
        <SectionLink
          section="top"
          onClick={() => setMobileOpen(false)}
          className="flex shrink-0 items-center gap-2 no-underline"
          style={{ color: 'var(--text)' }}
        >
          <Brand />
        </SectionLink>

        {/* Desktop Nav */}
        <nav
          aria-label="Primary navigation"
          className={`hidden min-w-0 flex-1 items-center justify-center gap-1 ${menuOnly ? '2xl:flex' : 'lg:flex'}`}
        >
          {allNavItems.map((item) => {
            const active = item.to
              ? item.section
                ? location.pathname === '/' && location.state?.homeSection === item.section
                : location.pathname.startsWith(item.to)
              : false;
            const linkCls = `relative inline-flex h-[40px] items-center rounded-[8px] px-3 text-[14px] font-medium whitespace-nowrap no-underline transition-colors duration-150 ${
              active
                ? 'text-[var(--text)] font-semibold'
                : 'text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-subtle)]'
            }`;
            const activeBar = active ? (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-3 bottom-1 left-3 h-[2px] rounded-full bg-[var(--accent)]"
              />
            ) : null;

            return item.href ? (
              <a
                key={item.href}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMobileOpen(false)}
                className={linkCls}
              >
                {item.label}
              </a>
            ) : (
              <SectionLink
                key={item.section || item.to}
                section={item.section}
                to={item.to}
                aria-current={active ? 'page' : undefined}
                onClick={() => setMobileOpen(false)}
                className={linkCls}
              >
                {item.label}
                {activeBar}
              </SectionLink>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-[10px] border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text)] transition-colors duration-150 hover:border-[var(--accent)]"
          >
            {isDark ? <Sun size={17} strokeWidth={1.75} /> : <Moon size={17} strokeWidth={1.75} />}
          </button>

          <Link
            to={accountPath}
            className="r1-header-account-link inline-flex min-h-11 items-center px-2 text-[14px] font-semibold whitespace-nowrap text-[var(--text)] no-underline hover:underline"
          >
            {accountLabel}
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-panel"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className={`inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-[10px] border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text)] ${menuOnly ? '2xl:hidden' : 'lg:hidden'}`}
          >
            {mobileOpen ? (
              <X size={18} strokeWidth={1.75} />
            ) : (
              <Menu size={18} strokeWidth={1.75} />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div
          id="mobile-nav-panel"
          className={`max-h-[calc(100dvh-74px)] overflow-y-auto border-t border-[var(--border)] bg-[var(--surface)] ${menuOnly ? '2xl:hidden' : 'lg:hidden'}`}
        >
          <div className="r1-container flex flex-col gap-1 py-4">
            {allNavItems.map((item) =>
              item.href ? (
                <a
                  key={item.href}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMobileOpen(false)}
                  className="flex h-[44px] items-center rounded-[8px] px-3 text-[15px] text-[var(--text)] no-underline hover:bg-[var(--surface-subtle)]"
                >
                  {item.label}
                </a>
              ) : (
                <SectionLink
                  key={item.section || item.to}
                  section={item.section}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className="flex h-[44px] items-center rounded-[8px] px-3 text-[15px] text-[var(--text)] no-underline hover:bg-[var(--surface-subtle)]"
                >
                  {item.label}
                </SectionLink>
              ),
            )}
            <div className="mt-2 flex flex-col gap-2 border-t border-[var(--border)] pt-3">
              <Link
                to={accountPath}
                onClick={() => setMobileOpen(false)}
                className="r1-btn-secondary w-full no-underline"
              >
                {accountLabel}
              </Link>
              {!isAuthenticated && (
                <>
                  <Link
                    to="/signup"
                    onClick={() => setMobileOpen(false)}
                    className="r1-btn-primary w-full no-underline"
                  >
                    Start free trial
                  </Link>
                  <TermsLink />
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
