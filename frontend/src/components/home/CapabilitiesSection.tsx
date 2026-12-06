import {
  Analytics01Icon,
  CheckmarkBadge02Icon,
  FingerPrintIcon,
  Mic01Icon,
  Share08Icon,
  ShieldCheckIcon,
  UserGroupIcon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { RevealBlock } from '@/components/home/RevealBlock';
import MagicBento, { type MagicBentoItem } from '@/components/reactbits/MagicBento';
import { useTheme } from '@/hooks/useTheme';

const HIRING_BENTO_ITEMS: MagicBentoItem[] = [
  {
    id: 'screening-pace',
    label: 'Screening Pace',
    title: 'Screen on every schedule',
    description: 'Candidates join on their own time — zero calendar chasing.',
    icon: <HugeiconsIcon icon={Analytics01Icon} size={14} strokeWidth={1.9} />,
    visual: 'analytics',
    visualOptions: {
      chartValues: [18, 24, 22, 34, 31, 46, 52, 68, 74, 96, 118, 142],
      chartUnit: '',
      chartBadge: '+34% faster',
      chartNotePrefix: 'Day',
    },
  },
  {
    id: 'clear-rankings',
    label: 'Clear Rankings',
    title: 'Instant fit scores',
    description: 'Clear 0–100 scorecards ready moments after every call.',
    icon: <HugeiconsIcon icon={CheckmarkBadge02Icon} size={14} strokeWidth={1.9} />,
    visual: 'dashboard',
    visualOptions: {
      barValue: '88/100',
      barNote: 'Top shortlist',
    },
  },
  {
    id: 'team-alignment',
    label: 'Team Review',
    title: 'Share clear scorecards with hiring managers',
    description:
      'Review quote-backed summaries, voice transcripts, and hiring decisions together in one live link without exporting spreadsheets.',
    icon: <HugeiconsIcon icon={UserGroupIcon} size={14} strokeWidth={1.9} />,
    visual: 'collaboration',
    colSpan: 2,
    rowSpan: 2,
    visualOptions: {
      docTitle: 'Scorecard · Priya Nair',
      cursors: ['Sarah (HR)', 'Raj (Lead)'],
    },
  },
  {
    id: 'automated-flow',
    label: '3-Click Workflow',
    title: 'From invite link to shortlist automatically',
    description:
      'Pick any department template, send one browser link by email or WhatsApp, and let RoundOne conduct structured follow-ups.',
    icon: <HugeiconsIcon icon={Mic01Icon} size={14} strokeWidth={1.9} />,
    visual: 'automation',
    colSpan: 2,
    rowSpan: 2,
    visualOptions: {
      triggerTitle: 'Invite link shared',
      triggerMeta: '116+ role templates',
      triggerIcon: <HugeiconsIcon icon={Share08Icon} size={15} strokeWidth={1.9} />,
      steps: [
        { label: 'Candidate opens link', time: 'Instant' },
        { label: 'Natural voice screen', time: '15m' },
        { label: 'Quotes & skills verified', time: '18s' },
        { label: 'Shortlist & verdict ready', time: 'Done' },
      ],
    },
  },
  {
    id: 'team-sync',
    label: 'No App Downloads',
    title: 'Works in any browser',
    description: 'Candidates open one link on phone or laptop, and alerts sync to Slack or ATS.',
    icon: <HugeiconsIcon icon={Share08Icon} size={14} strokeWidth={1.9} />,
    visual: 'integration',
  },
  {
    id: 'trust-checks',
    label: 'Honest Screening',
    title: 'Built-in trust checks',
    description: 'Gently flags tab switches and unusual activity without invasive setup.',
    icon: <HugeiconsIcon icon={ShieldCheckIcon} size={14} strokeWidth={1.9} />,
    visual: 'security',
    visualOptions: {
      securityItems: [
        {
          label: 'Tab-switch check',
          icon: <HugeiconsIcon icon={ShieldCheckIcon} size={14} strokeWidth={1.9} />,
        },
        {
          label: 'Verified session',
          icon: <HugeiconsIcon icon={FingerPrintIcon} size={14} strokeWidth={1.9} />,
        },
      ],
    },
  },
];

export function CapabilitiesSection() {
  const { isDark } = useTheme();

  return (
    <section
      id="capabilities"
      className="r1-section border-b border-[var(--border)] bg-[var(--bg)]"
      aria-labelledby="capabilities-heading"
    >
      <div className="r1-container">
        <RevealBlock className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div className="max-w-[60ch]">
            <p className="font-mono text-[12px] uppercase tracking-[0.08em] text-[var(--accent)]">
              Designed for simplicity
            </p>
            <h2
              id="capabilities-heading"
              className="mt-2.5 font-display text-[38px] leading-[1.06] tracking-[-0.02em] text-[var(--text)] md:text-[46px]"
            >
              Everything your team needs to screen{' '}
              <em className="italic" style={{ color: 'var(--accent)' }}>
                faster.
              </em>
            </h2>
          </div>
          <p className="max-w-[42ch] text-[16px] leading-[1.6] text-[var(--muted)]">
            Built so any founder, HR manager, or recruiter can get reliable hiring answers without
            technical training.
          </p>
        </RevealBlock>

        <RevealBlock className="mt-10" delayIndex={1}>
          <MagicBento
            items={HIRING_BENTO_ITEMS}
            columns={4}
            rowHeight={214}
            gap={14}
            radius={14}
            theme={isDark ? 'dark' : 'light'}
            glowColor={isDark ? '#E05A36' : '#B93815'}
            textAutoHide={false}
            enableSpotlight={true}
            enableBorderGlow={true}
            spotlightRadius={300}
            enableTilt={true}
            enableMagnetism={true}
            enableStars={false}
            clickEffect={true}
            intro={true}
          />
        </RevealBlock>
      </div>
    </section>
  );
}
