import { useState, type CSSProperties } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, Moon, Sun, X } from 'lucide-react';
import GlitchText from '@/components/reactbits/GlitchText';
import GradientText from '@/components/reactbits/GradientText';
import PillNav from '@/components/reactbits/PillNav';
import { useTheme } from '@/hooks/useTheme';
import { useAuth } from '@/contexts/AuthContext';

interface SiteHeaderProps {
  onActionPreview?: (actionLabel: string) => void;
}

const NAV_LINKS = [
  { label: 'How it works', to: '/#how-it-works' },
  { label: 'Inside a call', to: '/#inside-interview' },
  { label: 'Pricing', to: '/pricing' },
  { label: 'Blog', to: '/blog' },
  { label: 'About', to: '/about' },
];

export function SiteHeader(_props: SiteHeaderProps) {
  const { isDark, toggleTheme } = useTheme();
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLinkClick = (to: string) => {
    setMobileOpen(false);
    if (to.startsWith('/#') && location.pathname === '/') {
      const targetId = to.slice(2);
      document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <header
      className="sticky top-0 z-40 border-b backdrop-blur-md"
      style={{
        backgroundColor: 'var(--header-bg)',
        borderColor: 'var(--border)',
      }}
    >
      <div className="r1-container flex h-16 items-center justify-between gap-4">
        {/* Brand */}
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="flex shrink-0 items-center gap-2.5 no-underline"
          style={{ color: 'var(--text)' }}
        >
          <span
            className="flex h-7 items-center gap-1.5 rounded-[7px] border px-2 font-mono text-[12px] font-semibold tracking-tight"
            style={{
              backgroundColor: 'var(--code-surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--code-text)',
            }}
            aria-hidden="true"
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: 'var(--accent)' }}
            />
            R1
          </span>
          <GradientText
            colors={['#ffffff', '#f43f5e', '#000000']}
            animationSpeed={4}
            variant="conic"
            glow={0.4}
            className="font-display text-[23px] leading-none tracking-[-0.01em]"
          >
            RoundOne
          </GradientText>
          <span className="hidden font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--muted)] sm:inline">
            AI
          </span>
        </Link>

        {/* Desktop Nav */}
        <div className="hidden min-w-0 flex-1 justify-center md:flex">
          <PillNav
            ariaLabel="Primary navigation"
            theme="auto"
            layout="joined"
            size="sm"
            surface="solid"
            itemStyle="text"
            hoverEffect="glide"
            indicator="pill"
            collapse="never"
            intro={true}
            style={
              {
                '--pn-shadow': 'inset 0 0 0 1px var(--border)',
              } as CSSProperties
            }
            activeValue={
              NAV_LINKS.find((item) =>
                item.to.startsWith('/#')
                  ? location.pathname === '/' && location.hash === item.to.slice(1)
                  : location.pathname.startsWith(item.to),
              )?.to ?? ''
            }
            items={NAV_LINKS.map((item) => ({
              value: item.to,
              label: item.label,
              to: item.to,
            }))}
            onItemClick={(item) => handleLinkClick(item.to || '/')}
          />
        </div>

        {/* Right Controls */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] transition-colors duration-150 hover:border-[var(--border-strong)]"
          >
            {isDark ? <Sun size={17} strokeWidth={1.75} /> : <Moon size={17} strokeWidth={1.75} />}
          </button>

          {isAuthenticated ? (
            <Link to="/app" className="hidden sm:inline-flex r1-btn-primary text-[14px] no-underline">
              <span className="inline-flex items-baseline">
                Workspace (
                <GlitchText
                  inline
                  mode="rgb"
                  speed={0.45}
                  intensity={0.35}
                  offset={2}
                  pauseBetween={2.8}
                  shadowColors={['#FEF08A', '#7DD3FC']}
                  className="font-sans text-[14px] font-semibold leading-none"
                >
                  {(user?.fullName || user?.full_name || user?.email || 'App').split(' ')[0]}
                </GlitchText>
                )
              </span>
            </Link>
          ) : (
            <Link
              to="/signin"
              className="hidden sm:inline-flex r1-btn-secondary text-[14px] no-underline"
            >
              Sign in
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-panel"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] md:hidden"
          >
            {mobileOpen ? <X size={18} strokeWidth={1.75} /> : <Menu size={18} strokeWidth={1.75} />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div
          id="mobile-nav-panel"
          className="border-t border-[var(--border)] bg-[var(--surface)] md:hidden"
        >
          <div className="r1-container flex flex-col gap-1 py-4">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => handleLinkClick(item.to)}
                className="flex h-[44px] items-center rounded-[8px] px-3 text-[15px] text-[var(--text)] no-underline hover:bg-[var(--surface-subtle)]"
              >
                {item.label}
              </Link>
            ))}
            <div className="mt-2 flex flex-col gap-2 border-t border-[var(--border)] pt-3">
              {isAuthenticated ? (
                <Link
                  to="/app"
                  onClick={() => setMobileOpen(false)}
                  className="r1-btn-primary w-full no-underline"
                >
                  Open workspace
                </Link>
              ) : (
                <>
                  <Link
                    to="/signin"
                    onClick={() => setMobileOpen(false)}
                    className="r1-btn-secondary w-full no-underline"
                  >
                    Sign in
                  </Link>
                  <Link
                    to="/signup"
                    onClick={() => setMobileOpen(false)}
                    className="r1-btn-primary w-full no-underline"
                  >
                    Start free trial
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
