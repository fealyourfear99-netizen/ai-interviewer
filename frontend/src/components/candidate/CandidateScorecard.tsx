import { ChevronDown, CheckCircle, BookOpen } from 'lucide-react';
export interface FinalReport {
  coding?: boolean;
  submitted?: number;
  total?: number;
  blind?: boolean;
  score: number | null;
  questions: {
    question: string;
    answer: string;
    score: number | null;
    covered: string[];
    missing: string[];
  }[];
}
const displayScore = (value: number | null) => (value == null ? 'Pending review' : value + '/100');
export function CandidateScorecard({ report }: { report: FinalReport }) {
  if (report.coding)
    return (
      <div className="fh-report">
        <h2 className="text-xl font-semibold">Coding report</h2>
        <p>
          {report.submitted} of {report.total} solutions submitted
        </p>
        <p>
          {report.blind
            ? 'Test results are shared with the hiring team.'
            : displayScore(report.score)}
        </p>
      </div>
    );
  return (
    <div className="fh-report">
      <div className="fh-score-summary">
        <span>AI assessment</span>
        {report.score == null ? (
          <span>Pending review</span>
        ) : (
          <>
            <strong className="fh-score-value">{displayScore(report.score)}</strong>
            <meter aria-label="AI assessment score" min={0} max={100} value={report.score} />
          </>
        )}
      </div>
      {report.questions.length > 0 && (
        <p className="text-sm text-[var(--muted)]">
          Choose a question to see your answer and what you could improve
        </p>
      )}
      {report.questions.map((q, i) => (
        <details key={i}>
          <summary>
            <span>{i + 1}</span>
            {q.question}
            <ChevronDown aria-hidden="true" size={18} />
          </summary>
          <div>
            <h4>Your answer</h4>
            <p className="whitespace-pre-wrap">{q.answer || 'No answer recorded.'}</p>
            <h4>Question score · {displayScore(q.score)}</h4>
            {q.covered.length > 0 && (
              <>
                <h4>
                  <CheckCircle size={16} />
                  What you covered
                </h4>
                <ul>
                  {q.covered.map((point, index) => (
                    <li key={index}>{point}</li>
                  ))}
                </ul>
              </>
            )}
            {q.missing.length > 0 && (
              <>
                <h4>
                  <BookOpen size={16} />
                  Areas to review
                </h4>
                <ul>
                  {q.missing.map((point, index) => (
                    <li key={index}>{point}</li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </details>
      ))}
    </div>
  );
}
