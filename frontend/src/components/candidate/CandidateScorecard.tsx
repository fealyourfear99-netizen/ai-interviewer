import { ChevronDown, CheckCircle, BookOpen } from 'lucide-react';
export interface FinalReport {
  score: number | null;
  scoring?: { explanation: string; pointsPerSkip: number; skippedQuestions: number[] };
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
      {report.scoring && (
        <section className="my-4 text-sm">
          <h4>How your score was calculated</h4>
          {report.scoring.skippedQuestions.length > 0 && (
            <p>
              Each skipped question counts as zero in the average and costs{' '}
              {report.scoring.pointsPerSkip} extra points.
            </p>
          )}
          <p>{report.scoring.explanation}</p>
        </section>
      )}
      {report.questions.length > 0 && (
        <p className="text-sm text-[var(--muted)]">
          Choose a question to see your answer and what you could improve
        </p>
      )}
      {report.questions.map((q, i) => (
        <details key={i}>
          <summary>
            <span>{i + 1}</span>
            {report.scoring?.skippedQuestions.includes(i + 1) && 'Skipped · '}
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
