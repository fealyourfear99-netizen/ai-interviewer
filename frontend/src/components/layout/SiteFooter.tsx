import { Link } from 'react-router-dom';
import { Brand } from '@/components/layout/Brand';

export function SiteFooter() {
  return (
    <footer className="border-t border-[var(--border)] bg-[var(--bg)] py-16">
      <div className="r1-container">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4">
          {/* Column 1: Brand */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2.5 text-[var(--text)]">
              <Brand />
            </div>
            <p className="m-0 max-w-[30ch] text-[14px] leading-relaxed text-[var(--muted)]">
              Hiring teams invite candidates and publish decisions. Candidates can revisit their answers, AI scores and hiring team feedback.
            </p>
          </div>

          {/* Column 2: Product */}
          <div>
            <h3 className="font-sans text-[14px] font-semibold text-[var(--text)]">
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
                  Interview demo
                </Link>
              </li>
              <li>
                <Link
                  to="/pricing"
                  className="text-[var(--muted)] no-underline transition-colors duration-150 hover:text-[var(--text)] hover:underline"
                >
                  Interview pricing
                </Link>
              </li>
              <li>
                <Link
                  to="/app"
                  className="text-[var(--muted)] no-underline transition-colors duration-150 hover:text-[var(--text)] hover:underline"
                >
                  Recruiter workspace
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Resources */}
          <div>
            <h3 className="font-sans text-[14px] font-semibold text-[var(--text)]">
              Resources
            </h3>
            <ul className="mt-4 flex list-none flex-col gap-2.5 p-0 text-[14px]">
              <li>
                <Link
                  to="/blog"
                  className="text-[var(--muted)] no-underline transition-colors duration-150 hover:text-[var(--text)] hover:underline"
                >
                  Hiring guides
                </Link>
              </li>
              <li>
                <Link
                  to="/about"
                  className="text-[var(--muted)] no-underline transition-colors duration-150 hover:text-[var(--text)] hover:underline"
                >
                  About FlexHire
                </Link>
              </li>
              <li>
                <Link
                  to="/careers"
                  className="text-[var(--muted)] no-underline transition-colors duration-150 hover:text-[var(--text)] hover:underline"
                >
                  Browse open roles
                </Link>
              </li>
              <li>
                <Link
                  to="/portal/profile"
                  className="text-[var(--muted)] hover:underline"
                >
                  Candidate profile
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
            <h3 className="font-sans text-[14px] font-semibold text-[var(--text)]">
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
          <span>&copy; 2026 FlexHire. All rights reserved.</span>
          <span className="text-[12px]">
            Landscape by <a href="https://commons.wikimedia.org/wiki/File:Vallee-brouillard.jpg" className="underline">Thomas Bresson</a>
            {' '}(<a href="https://creativecommons.org/licenses/by/3.0/" className="underline">CC BY 3.0</a>), cropped.
          </span>
        </div>
      </div>
    </footer>
  );
}
