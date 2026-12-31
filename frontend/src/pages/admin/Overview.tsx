import { WorkspaceSummary } from '@/components/shared/WorkspaceSummary';
import { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import type { AdminConsoleModel } from './useAdminConsole';
const activityTime = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});
function formatActivityTime(value?: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : activityTime.format(date);
}
export function Overview({ model }: { model: AdminConsoleModel }) {
  const { tab, statsData, activities } = model;
  return (
    <>
      {tab === 'overview' && statsData && (
        <div className="grid min-w-0 grid-cols-1 gap-6">
          <WorkspaceSummary
            items={[
              {
                label: 'Recruiter accounts',
                value: statsData.users.total,
                detail: (
                  <>
                    {statsData.orgs}{' '}
                    {Number(statsData.orgs) === 1 ? 'organization' : 'organizations'} ·{' '}
                    {statsData.users.pending} pending
                  </>
                ),
              },
              {
                label: 'Interviews',
                value: statsData.interviews.total,
                detail:
                  Number(statsData.interviews.total) > 0
                    ? `${statsData.interviews.completed} completed (${statsData.completionRate}%)`
                    : 'No interviews yet',
              },
              {
                label: 'Average score',
                value: statsData.avgScore ?? '—',
                detail: (
                  <>
                    {statsData.candidates}{' '}
                    {Number(statsData.candidates) === 1 ? 'candidate' : 'candidates'} ·{' '}
                    {statsData.jobs} {Number(statsData.jobs) === 1 ? 'role' : 'roles'}
                  </>
                ),
              },
              {
                label: 'Estimated AI cost',
                value: Number(statsData.tokens.estCostInr).toLocaleString('en-IN', {
                  style: 'currency',
                  currency: 'INR',
                }),
                detail: `$${statsData.tokens.estCostUsd} USD`,
              },
            ]}
          />

          <div className="grid gap-6 lg:grid-cols-2">
            <MagicBentoPanel bodyClassName="p-4 sm:p-6" radius={12}>
              <h2 className="font-sans text-[16px] font-semibold">Top organizations</h2>
              <div className="mt-4 divide-y divide-[var(--border)]">
                {(statsData.topCompanies || []).map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-3 text-[14px] [overflow-wrap:anywhere]"
                  >
                    <div>
                      <p className="font-medium">{c.name}</p>
                      <p className="font-mono text-[12px] text-[var(--muted)]">
                        {(c.plan || 'Free trial').replaceAll('_', ' ')} ·{' '}
                        {c.included_interviews ?? 0} credits
                      </p>
                    </div>
                    <span className="fh-org-result">
                      {Number(c.interview_count) > 0 && (
                        <progress
                          aria-label={c.name + ' interviews completed'}
                          value={Number(c.completed_count) || 0}
                          max={Number(c.interview_count)}
                        />
                      )}
                      {Number(c.interview_count) > 0
                        ? `${c.completed_count} of ${c.interview_count} completed`
                        : 'No interviews yet'}
                    </span>
                  </div>
                ))}
                {statsData.topCompanies?.length === 0 && (
                  <p className="py-4 text-[14px] text-[var(--muted)]">
                    No organization activity yet.
                  </p>
                )}
              </div>
            </MagicBentoPanel>

            <MagicBentoPanel bodyClassName="p-4 sm:p-6" radius={12}>
              <h2 className="font-sans text-[16px] font-semibold">Recent admin activity</h2>
              <div className="mt-4 max-h-80 overflow-y-auto">
                {!activities.length && (
                  <p className="text-sm text-[var(--muted)]">No recent activity.</p>
                )}
                {activities.map((a, i) => (
                  <div
                    key={a.id || i}
                    className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] last:border-b-0 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold [overflow-wrap:anywhere]">
                        {a.action
                          .replaceAll('_', ' ')
                          .toLowerCase()
                          .replace(/^./, (letter) => letter.toUpperCase())}
                      </p>
                      <p className="truncate text-[12px] text-[var(--muted)]">
                        {a.actor_email || a.actor_name || 'System'}
                      </p>
                    </div>
                    <time
                      className="text-xs tabular-nums text-[var(--muted)]"
                      dateTime={a.created_at || undefined}
                      title={a.created_at || undefined}
                    >
                      {formatActivityTime(a.created_at)}
                    </time>
                  </div>
                ))}
              </div>
            </MagicBentoPanel>
          </div>
        </div>
      )}
    </>
  );
}
