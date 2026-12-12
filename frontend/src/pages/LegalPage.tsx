import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { PageShell } from '@/components/layout/PageShell';
import MagicBento, { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import { useDocumentHead } from '@/lib/seo';

interface LegalPageProps {
  doc: 'privacy' | 'terms';
}

export function LegalPage({ doc }: LegalPageProps) {
  const isPrivacy = doc === 'privacy';

  useDocumentHead({
    title: isPrivacy
      ? 'Privacy Policy (DPDP Act 2023) — FlexHire'
      : 'Terms of Service — FlexHire',
    description: isPrivacy
      ? 'Zero audio storage policy, data minimization, 90-day retention, and candidate rights under the DPDP Act 2023.'
      : 'Terms of Service, human-in-the-loop requirement, fairness constraints, and BYOK security obligations.',
  });

  return (
    <PageShell>
      <section className="py-12 md:py-16">
        <div className="r1-container r1-reading-column">
          <Link
            to="/"
            className="inline-flex items-center gap-2 font-mono text-[12px] uppercase text-[var(--muted)] no-underline hover:text-[var(--text)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to FlexHire
          </Link>

          <div className="mt-6">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[11px] font-semibold uppercase"
              style={{
                color: 'var(--status-green-text)',
                backgroundColor: 'var(--status-green-bg)',
              }}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {isPrivacy ? 'India DPDP Act 2023 Aligned' : 'Human-in-the-Loop Policy'}
            </span>
            <h1 className="mt-3 font-display text-[42px] leading-tight text-[var(--text)] md:text-[52px]">
              {isPrivacy ? 'Privacy Notice & Data Processing' : 'Terms of Service'}
            </h1>
            <p className="mt-2 font-mono text-[12px] text-[var(--muted)]">
              Last updated October 2026 · Version 1.0
            </p>
          </div>

          <MagicBentoPanel className="mt-8" bodyClassName="p-6" radius={12}>
            <p className="text-[15px] leading-[1.65] text-[var(--text)]">
              {isPrivacy ? (
                <>
                  FlexHire keeps a transcript of your answers for review. The hiring team makes the final decision.
                </>
              ) : (
                <>
                  FlexHire provides interview scores and supporting answers. Hiring teams review the evidence and make all hiring decisions.
                </>
              )}
            </p>
          </MagicBentoPanel>

          <MagicBento
            className="mt-6"
            columns={3}
            minCellWidth={200}
            rowHeight={136}
            autoHeight
            interactive
            enableTilt
            textAutoHide={false}
            gap={12}
            radius={12}
            items={
              isPrivacy
                ? [
                    {
                      id: 'privacy-audio',
                      label: 'Media Hygiene',
                      title: 'Zero Audio Recordings',
                      description: 'Audio is processed in memory. The interview record stores the text of your questions and answers.',
                    },
                    {
                      id: 'privacy-human',
                      label: 'DPDP / GDPR',
                      title: 'Human Authority Only',
                      description: 'Every scorecard stays strictly advisory until reviewed by a human recruiter.',
                    },
                    {
                      id: 'privacy-erase',
                      label: 'Retention Window',
                      title: '90-Day Default Purge',
                      description: 'Orgs control deletion timelines and candidate erasure requests on demand.',
                    },
                  ]
                : [
                    {
                      id: 'terms-advisory',
                      label: 'Decisioning',
                      title: 'Interview scores',
                      description: 'Automated scores organize evidence without replacing human hiring judgement.',
                    },
                    {
                      id: 'terms-integrity',
                      label: 'Proctoring',
                      title: 'Interview rules',
                      description: 'Candidates acknowledge room guidelines and integrity telemetry before starting.',
                    },
                    {
                      id: 'terms-vault',
                      label: 'Key Ownership',
                      title: 'Revocable BYOK Vault',
                      description: 'Enterprise workspaces retain ownership and revocation rights for Gemini keys.',
                    },
                  ]
            }
          />

          {isPrivacy ? (
            <div className="mt-8 space-y-8 text-[16px] leading-[1.7] text-[var(--text)]">
              <section>
                <h2 className="font-sans text-[20px] font-semibold">
                  1. Data Fiduciary &amp; Processor Role
                </h2>
                <p className="mt-2 text-[var(--muted)]">
                  Under the Digital Personal Data Protection Act, 2023, FlexHire acts as a data
                  processor on behalf of participating hiring organizations (Data Fiduciaries). For
                  privacy inquiries contact <code>support@roundone.ai</code>.
                </p>
              </section>
              <section>
                <h2 className="font-sans text-[20px] font-semibold">
                  2. Personal Data Collected
                </h2>
                <ul className="mt-2 list-disc space-y-1.5 pl-6 text-[var(--muted)]">
                  <li>Candidate identity (full name and contact email) provided by recruiters or self-registration.</li>
                  <li>Resume summaries, project experience, and skills statements.</li>
                  <li>Interview transcripts, submitted code, and interview activity recorded during the session.</li>
                  <li>Recruiter decisions and feedback shared with the candidate.</li>
                </ul>
              </section>
              <section>
                <h2 className="font-sans text-[20px] font-semibold">
                  3. Voice answers and interview reports
                </h2>
                <p className="mt-2 text-[var(--muted)]">
                  We do not permanently store raw audio recordings. Speech transcription converts
                  spoken answers into text that the hiring team can review.
                </p>
                <p className="mt-2 text-[var(--muted)]">
                  Verify the email address used for your interview to see your interview history.
                  Your hiring team chooses which results and written feedback to publish to your profile.
                </p>
              </section>
              <section>
                <h2 className="font-sans text-[20px] font-semibold">
                  4. 90-Day Retention &amp; Right to Erasure
                </h2>
                <p className="mt-2 text-[var(--muted)]">
                  Interview transcripts and dossiers retain for a maximum of 90 days unless erased
                  earlier by the recruiter via the DPDP Erasure action (`DELETE /candidates/:id`).
                </p>
              </section>
            </div>
          ) : (
            <div className="mt-8 space-y-8 text-[16px] leading-[1.7] text-[var(--text)]">
              <section>
                <h2 className="font-sans text-[20px] font-semibold">1. Permitted Use</h2>
                <p className="mt-2 text-[var(--muted)]">
                  You agree to operate FlexHire solely for lawful engineering recruitment,
                  technical screening, and internal calibration workflows.
                </p>
              </section>
              <section>
                <h2 className="font-sans text-[20px] font-semibold">
                  2. Human-in-the-Loop Requirement
                </h2>
                <p className="mt-2 text-[var(--muted)]">
                  Automated adverse employment decisions without human review are prohibited. Every
                  dossier surfaces direct transcript citations so human panels inspect evidence first.
                </p>
              </section>
              <section>
                <h2 className="font-sans text-[20px] font-semibold">
                  3. Non-Discrimination &amp; Fairness
                </h2>
                <p className="mt-2 text-[var(--muted)]">
                  Evaluation criteria score strictly on technical architecture reasoning, debugging,
                  and executed tests—suppressing accent, cadence, or demographic variance.
                </p>
              </section>
              <section>
                <h2 className="font-sans text-[20px] font-semibold">
                  4. Customer-Owned API Keys (BYOK)
                </h2>
                <p className="mt-2 text-[var(--muted)]">
                  API credentials supplied via Settings are encrypted with AES-256-GCM and may be
                  deleted from the vault by an organization owner at any time.
                </p>
              </section>
            </div>
          )}
        </div>
      </section>
    </PageShell>
  );
}
