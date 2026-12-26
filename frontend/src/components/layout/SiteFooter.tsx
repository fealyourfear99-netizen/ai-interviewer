import { PrivacyLink, TermsLink, CookieSettings } from '@/components/layout/PrivacyLink';
import { SectionLink } from './SectionLink';
import { Link } from 'react-router-dom';
import { Brand } from './Brand';
import { useSitePages } from '@/lib/siteConfig';
import { isSafeUrl } from '@/lib/sanitizeHtml';

export function SiteFooter() {
  const sitePages = useSitePages();
  const footerPages = sitePages.filter((p) => p.placement === 'footer' || p.placement === 'both');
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
              AI interviews and scorecards for hiring teams.
            </p>
          </div>

          {/* Column 2: Product */}
          <div>
            <h3 className="text-sm font-semibold text-[var(--text)]">Product</h3>
            <ul className="mt-4 flex list-none flex-col gap-3 p-0 text-[14px]">
              <li>
                <SectionLink
                  section="how-it-works"
                  className="text-[var(--muted)] no-underline transition-colors duration-150 hover:text-[var(--text)] hover:underline"
                >
                  How it works
                </SectionLink>
              </li>
              <li>
                <SectionLink
                  section="inside-interview"
                  className="text-[var(--muted)] no-underline transition-colors duration-150 hover:text-[var(--text)] hover:underline"
                >
                  Interview demo
                </SectionLink>
              </li>
              <li>
                <Link
                  to="/pricing"
                  className="text-[var(--muted)] no-underline transition-colors duration-150 hover:text-[var(--text)] hover:underline"
                >
                  Pricing
                </Link>
              </li>
              <li>
                <Link
                  to="/app"
                  className="text-[var(--muted)] no-underline transition-colors duration-150 hover:text-[var(--text)] hover:underline"
                >
                  Hiring workspace
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Resources */}
          <div>
            <h3 className="text-sm font-semibold text-[var(--text)]">Resources</h3>
            <ul className="mt-4 flex list-none flex-col gap-3 p-0 text-[14px]">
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
                  className="text-[var(--muted)] no-underline transition-colors duration-150 hover:text-[var(--text)] hover:underline"
                  to="/interview"
                >
                  Join an interview
                </Link>
              </li>
              <li>
                <Link
                  className="text-[var(--muted)] no-underline transition-colors duration-150 hover:text-[var(--text)] hover:underline"
                  to="/portal/profile"
                >
                  My interview reports
                </Link>
              </li>
              <li>
                <Link
                  to="/careers"
                  className="text-[var(--muted)] no-underline transition-colors duration-150 hover:text-[var(--text)] hover:underline"
                >
                  Find open roles
                </Link>
              </li>
              <li>
                <Link
                  reloadDocument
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
            <h3 className="text-sm font-semibold text-[var(--text)]">Company &amp; Legal</h3>
            <ul className="mt-4 flex list-none flex-col gap-3 p-0 text-[14px]">
              <li>
                <PrivacyLink className="text-[var(--muted)] no-underline transition-colors duration-150 hover:text-[var(--text)] hover:underline" />
              </li>
              <li>
                <TermsLink />
              </li>
              <li>
                <CookieSettings />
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
              {footerPages.map((p) => {
                const isExternal = Boolean(
                  p.link_url &&
                  !p.has_content &&
                  isSafeUrl(p.link_url, true, false) &&
                  /^https?:\/\//i.test(p.link_url),
                );
                return (
                  <li key={p.id}>
                    {isExternal ? (
                      <a
                        href={p.link_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[var(--muted)] no-underline transition-colors duration-150 hover:text-[var(--text)] hover:underline"
                      >
                        {p.title}
                      </a>
                    ) : (
                      <Link
                        to={`/p/${encodeURIComponent(p.slug)}`}
                        className="text-[var(--muted)] no-underline transition-colors duration-150 hover:text-[var(--text)] hover:underline"
                      >
                        {p.title}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-[var(--border)] pt-6 pb-12 text-[13px] text-[var(--muted)] sm:flex-row sm:items-center md:pb-0">
          <span>&copy; 2026 FlexHire. All rights reserved.</span>
          <span>
            <Link
              to="/portal/profile"
              className="text-[var(--muted)] no-underline transition-colors duration-150 hover:text-[var(--text)] hover:underline"
            >
              Candidate sign in
            </Link>
          </span>
        </div>
      </div>
    </footer>
  );
}
