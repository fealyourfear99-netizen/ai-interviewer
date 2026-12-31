import { InterviewNote } from '@/components/shared/InterviewNote';
import { questionCount } from '@/components/shared/QuestionCount';
import { useState } from 'react';
import { Plus, ArrowUpRight, FileCheck2, Send, SlidersHorizontal } from 'lucide-react';
import { Link } from 'react-router-dom';
import { MagicBentoPanel } from '@/components/reactbits/MagicBento';
import type { JobRecord } from '@/types/app';

interface WorkshopProps {
  jobs: JobRecord[];
  loading: boolean;
  error: string;
  onRetry: () => void;
  onCreate: () => void;
  onInvite: (job: JobRecord) => void;
}

export function HiringWorkshop({
  jobs,
  loading,
  error,
  onRetry,
  onCreate,
  onInvite,
}: WorkshopProps) {
  const [step, setStep] = useState(0);
  const [roleId, setRoleId] = useState('');
  const role = jobs.find((job) => job.id === roleId) ?? jobs[0];
  const path = role ? `/app/interviews/${encodeURIComponent(role.id)}` : '';
  return (
    <section aria-label="Hiring workshop" className="r1-workbench">
      <MagicBentoPanel radius={18} bodyClassName="r1-workbench-layout">
        <div className="r1-workbench-role">
          {role && <InterviewNote moment="questions" />}
          <h2>
            {loading || error || role ? (
              'Interview setup'
            ) : (
              <>
                Create your <em>first interview</em>
              </>
            )}
          </h2>
          {loading ? (
            <p role="status">Loading roles…</p>
          ) : error ? (
            <div role="alert">
              <p>{error}</p>
              <button className="r1-btn-secondary" onClick={onRetry}>
                Retry
              </button>
            </div>
          ) : role ? (
            <>
              <label htmlFor="workshop-role">Choose a role</label>
              <select
                id="workshop-role"
                value={role.id}
                onChange={(event) => setRoleId(event.target.value)}
              >
                {jobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.title}
                  </option>
                ))}
              </select>
              <p>
                {[
                  role.max_minutes && `${role.max_minutes} min`,
                  role.max_questions && `${questionCount(role.max_questions)} questions`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </>
          ) : (
            <p>Start with a role template or describe the job and skills you want to assess.</p>
          )}
          <div className="fh-workshop-actions">
            <button type="button" className="r1-btn-primary" onClick={onCreate}>
              <Plus size={18} />
              {role ? 'New interview' : 'Create interview'}
            </button>
            <Link to="/app/templates">
              Browse templates <ArrowUpRight size={17} />
            </Link>
          </div>
        </div>
        {!role ? (
          <div className="fh-workshop-guide">
            <InterviewNote moment={(['questions', 'invite', 'review'] as const)[step]} />
            <div role="group" aria-label="How interviews work">
              {['Set up', 'Invite', 'Review'].map((label, i) => (
                <button
                  type="button"
                  key={label}
                  onClick={() => setStep(i)}
                  aria-pressed={step === i}
                >
                  {i + 1}. {label}
                </button>
              ))}
            </div>
            <p aria-live="polite" key={step}>
              {
                [
                  'Choose the skills, questions and time limit for your role.',
                  'Share one link. Candidates can answer by voice or text.',
                  'Read the answers behind each AI score, then choose whom to invite back.',
                ][step]
              }
            </p>
          </div>
        ) : (
          <div className="r1-workbench-tasks" key={role.id}>
            <h2>Interview steps</h2>
            <ol>
              <li>
                <SlidersHorizontal aria-hidden="true" />
                <div>
                  <h3>Prepare</h3>
                  <p>Choose skills and questions.</p>
                </div>
                {!loading && !error && (
                  <Link to={path} className="r1-btn-secondary">
                    Edit interview
                  </Link>
                )}
              </li>
              <li>
                <Send aria-hidden="true" />
                <div>
                  <h3>{role.hiring_closed ? 'Hiring paused' : 'Invite candidates'}</h3>
                  <p>
                    {role.hiring_closed
                      ? 'Reopen this role before you invite candidates.'
                      : 'Email or share a link.'}
                  </p>
                </div>
                {!loading &&
                  !error &&
                  (role.hiring_closed ? (
                    <Link to="/app/interviews" className="r1-btn-secondary">
                      Manage roles
                    </Link>
                  ) : (
                    <button
                      type="button"
                      className="r1-btn-secondary"
                      onClick={() => onInvite(role)}
                    >
                      Invite
                    </button>
                  ))}
              </li>
              <li>
                <FileCheck2 aria-hidden="true" />
                <div>
                  <h3>Review</h3>
                  <p>Compare scores and answers.</p>
                </div>
                {!loading && !error && (
                  <Link to={`${path}/results`} className="r1-btn-secondary">
                    View results
                  </Link>
                )}
              </li>
            </ol>
          </div>
        )}
      </MagicBentoPanel>
    </section>
  );
}
