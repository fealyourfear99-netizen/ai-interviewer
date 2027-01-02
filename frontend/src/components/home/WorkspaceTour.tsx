import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { ArrowRight, Users, ListChecks, NotebookPen } from 'lucide-react';

const views = [
  { id: 'people', label: 'Compare answers', icon: Users },
  { id: 'skills', label: 'Choose skills', icon: ListChecks },
  { id: 'notes', label: 'Plan a follow-up', icon: NotebookPen },
] as const;
const applicants = [
  ['Priya Nair', 'He needed it by four, not just by the end of the day.', 86],
  ['Rhea Shah', 'I stayed on the phone while she checked the replacement order.', 83],
  ['Kabir Ali', 'I asked the courier to call me when the parcel arrived.', 78],
] as const;

type TourView = (typeof views)[number]['id'] | 'manual';
export function WorkspaceTour({
  view,
  setView,
}: {
  view: TourView;
  setView: (view: TourView) => void;
}) {
  const { isAuthenticated } = useAuth();
  const manual = view === 'manual';
  const destination =
    view === 'skills' ? '/app/interviews' : view === 'people' ? '/app/candidates' : '/app';
  const benefits = {
    manual:
      'Separate calls leave you piecing together what each candidate said from scattered notes.',
    people: 'Compare three answers to the same question without searching through call notes.',
    skills: 'Decide what a good answer should cover before the first interview.',
    notes:
      'Take a specific follow-up into your next call, based on what the candidate actually said.',
  };
  return (
    <section className="fh-tour r1-section" aria-labelledby="workspace-tour-heading">
      <div className="r1-container">
        <div>
          <span className="fh-kicker">03 / Review</span>
          <h2 id="workspace-tour-heading">
            You decide <em>who to meet.</em>
          </h2>
          <p className="fh-subtitle" key={view}>
            {benefits[view]}
          </p>
          <div role="group" aria-label="Workspace views" className="fh-tour-actions">
            {views.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-pressed={view === id}
                onClick={() => {
                  setView(id);
                }}
              >
                <Icon size={18} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
          <Link className="fh-text-link mt-4" to={isAuthenticated ? destination : '/signup'}>
            {isAuthenticated ? 'Open workspace' : 'Start free trial'}{' '}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <div>
          <div className="fh-comparison" role="group" aria-label="Compare first rounds">
            <button type="button" aria-pressed={manual} onClick={() => setView('manual')}>
              Manual calls
            </button>
            <button type="button" aria-pressed={!manual} onClick={() => setView('people')}>
              With FlexHire
            </button>
          </div>
          {manual ? (
            <div className="fh-tour-preview fh-manual" aria-live="polite">
              <p>Customer support · Example call notes</p>
              <ul>
                <li>
                  <h3>9:00 · Priya</h3>
                  <p>Resolved a late gift delivery. Check what she promised the customer.</p>
                </li>
                <li>
                  <h3>10:30 · Rhea</h3>
                  <p>Asked about a replacement. Answer is in my notebook.</p>
                </li>
                <li>
                  <h3>14:00 · Kabir</h3>
                  <p>Reschedule call. Still need to ask about follow-through.</p>
                </li>
              </ul>
            </div>
          ) : (
            <div key={view} className="fh-tour-preview" aria-live="polite">
              <p>Customer support · Example candidates and scores</p>
              {view === 'people' && (
                <ul>
                  {applicants.map(([name, quote, score]) => (
                    <li key={name}>
                      <h3>
                        {name}
                        <span>{score}/100</span>
                      </h3>
                      <div className="fh-score-track" aria-hidden="true">
                        <span style={{ width: score + '%' }} />
                      </div>
                      <p>“{quote}”</p>
                    </li>
                  ))}
                </ul>
              )}
              {view === 'skills' && (
                <ul>
                  <li>
                    <h3>Listening</h3>
                    <p>Did they find out why the delivery mattered?</p>
                  </li>
                  <li>
                    <h3>Problem solving</h3>
                    <p>Did they offer a practical fix?</p>
                  </li>
                  <li>
                    <h3>Follow-through</h3>
                    <p>Did they check the outcome?</p>
                  </li>
                </ul>
              )}
              {view === 'notes' && (
                <ul>
                  <li>
                    <h3>Priya Nair</h3>
                    <p>“I called the nearest shop and asked them to hold the same toy.”</p>
                  </li>
                  <li>
                    <h3>Recruiter’s note</h3>
                    <p>Priya found a local fix. How does she handle a delay she can’t prevent?</p>
                  </li>
                  <li>
                    <h3>Ask on the next call</h3>
                    <p>“What would you have tried if that shop had sold out?”</p>
                  </li>
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
