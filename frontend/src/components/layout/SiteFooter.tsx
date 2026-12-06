import { Link } from 'react-router-dom';
import GradientText from '@/components/reactbits/GradientText';

export function SiteFooter() {
  return (
    <footer className="border-t border-[var(--border)] bg-[var(--bg)] py-16">
      <div className="r1-container">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4">
          {/* Column 1: Brand */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2.5 text-[var(--text)]">
              <span
                className="flex h-6 items-center gap-1.5 rounded-[6px] border px-2 font-mono text-[11px] font-semibold"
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
                className="font-display text-[22px] leading-none"
              >
                RoundOne AI
              </GradientText>
            </div>
            <p className="m-0 max-w-[30ch] text-[14px] leading-relaxed text-[var(--muted)]">
              Friendly automated first-round interviews and clear scorecards for growing hiring
              teams.
            </p>
            <div className="mt-1 inline-flex items-center gap-2 font-mono text-[12px] text-[var(--muted)]">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: 'var(--status-green-text)' }}
                aria-hidden="true"
              />
              <span>All interview rooms online</span>
            </div>
          </div>

          {/* Column 2: Product */}
          <div>
            <h3 className="font-mono text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--text)]">
              Product
            </h3>
            <ul className="mt-4 flex list-none flex-col gap-2.5 p-0 text-[14px]">
              <li>
                <Link
                  to="/#how-it-works"
                  className="text-[var(--muted)] no-underline transition-colors duration-150 hover:text-[var(--text)] hover:underline"
                >
                  How it works
                </Link>
              </li>
              <li>
                <Link
                  to="/#inside-interview"
                  className="text-[var(--muted)] no-underline transition-colors duration-150 hover:text-[var(--text)] hover:underline"
                >
                  Inside a call
                </Link>
              </li>
              <li>
                <Link
                  to="/pricing"
                  className="text-[var(--muted)] no-underline transition-colors duration-150 hover:text-[var(--text)] hover:underline"
                >
                  Pricing estimator
                </Link>
              </li>
              <li>
                <Link
                  to="/app"
                  className="text-[var(--muted)] no-underline transition-colors duration-150 hover:text-[var(--text)] hover:underline"
                >
                  Recruiter console
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Resources */}
          <div>
            <h3 className="font-mono text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--text)]">
              Resources
            </h3>
            <ul className="mt-4 flex list-none flex-col gap-2.5 p-0 text-[14px]">
              <li>
                <Link
                  to="/blog"
                  className="text-[var(--muted)] no-underline transition-colors duration-150 hover:text-[var(--text)] hover:underline"
                >
                  Hiring playbooks
                </Link>
              </li>
              <li>
                <Link
                  to="/about"
                  className="text-[var(--muted)] no-underline transition-colors duration-150 hover:text-[var(--text)] hover:underline"
                >
                  About RoundOne
                </Link>
              </li>
              <li>
                <Link
                  to="/careers"
                  className="text-[var(--muted)] no-underline transition-colors duration-150 hover:text-[var(--text)] hover:underline"
                >
                  Careers portal
                </Link>
              </li>
              <li>
                <Link
                  to="/admin"
                  className="text-[var(--muted)] no-underline transition-colors duration-150 hover:text-[var(--text)] hover:underline"
                >
                  Platform admin
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: Company & Legal */}
          <div>
            <h3 className="font-mono text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--text)]">
              Company &amp; Legal
            </h3>
            <ul className="mt-4 flex list-none flex-col gap-2.5 p-0 text-[14px]">
              <li>
                <Link
                  to="/privacy"
                  className="text-[var(--muted)] no-underline transition-colors duration-150 hover:text-[var(--text)] hover:underline"
                >
                  Privacy Policy (DPDP)
                </Link>
              </li>
              <li>
                <Link
                  to="/terms"
                  className="text-[var(--muted)] no-underline transition-colors duration-150 hover:text-[var(--text)] hover:underline"
                >
                  Terms of Service
                </Link>
              </li>
              <li>
                <Link
                  to="/signin"
                  className="text-[var(--muted)] no-underline transition-colors duration-150 hover:text-[var(--text)] hover:underline"
                >
                  Sign in
                </Link>
              </li>
              <li>
                <a
                  href="mailto:support@roundone.ai"
                  className="text-[var(--muted)] no-underline transition-colors duration-150 hover:text-[var(--text)] hover:underline"
                >
                  Contact support
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-[var(--border)] pt-6 text-[13px] text-[var(--muted)] sm:flex-row sm:items-center">
          <span>&copy; 2026 RoundOne AI. All rights reserved.</span>
          <span className="font-mono text-[12px]">Easy setup · 120+ Role Templates</span>
        </div>
      </div>
    </footer>
  );
}
