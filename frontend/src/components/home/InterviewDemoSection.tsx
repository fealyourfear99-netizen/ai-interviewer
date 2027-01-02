import { SectionLink } from '../layout/SectionLink';
import { useState } from 'react';

import { SampleAudio } from './SampleAudio';
import { ArrowLeft, ArrowRight, AudioLines, Highlighter, ListChecks } from 'lucide-react';

const samples = [
  {
    skill: 'Listening',
    clip: {
      src: new URL('../../assets/sample/listening.mp3', import.meta.url).href,
      answerAt: 3.87,
      duration: 14.17,
      waveform: [
        3, 16, 13, 10, 13, 5, 15, 15, 12, 11, 12, 3, 3, 3, 3, 8, 14, 10, 7, 12, 12, 10, 10, 8, 5,
        12, 7, 8, 3, 3, 10, 13, 5, 9, 15, 8, 8, 3, 3, 8, 24, 12, 9, 9, 9, 12, 11, 11, 9, 5, 3, 3,
      ],
    },
    prompt: 'Tell me about a time a delivery went wrong.',
    answer:
      'A dad called because his daughter’s birthday gift was still at the depot. I asked what time the party started. ',
    key: 'He needed it by four, not just by the end of the day.',
    score: 90,
    observation: 'Priya asked about the deadline before offering a fix.',
    followUp: 'How did you keep him updated while you checked on the gift?',
  },
  {
    skill: 'Problem solving',
    clip: {
      src: new URL('../../assets/sample/problem-solving.mp3', import.meta.url).href,
      answerAt: 3.47,
      duration: 11.74,
      waveform: [
        3, 17, 20, 20, 17, 17, 6, 21, 21, 18, 16, 10, 3, 3, 3, 3, 11, 17, 19, 12, 15, 12, 6, 3, 3,
        12, 14, 24, 19, 13, 12, 3, 19, 16, 15, 11, 15, 15, 10, 8, 3, 3, 11, 13, 20, 16, 15, 8, 11,
        4, 3, 3,
      ],
    },
    prompt: 'What did you do once you knew the deadline?',
    answer: 'The driver had already left. ',
    key: 'I called the nearest shop and asked them to hold the same toy.',
    after: ' He picked it up on the way to the party.',
    score: 86,
    observation: 'Priya found a local pickup option in time for the party.',
    followUp: 'What would you have tried if that shop had sold out?',
  },
  {
    skill: 'Follow-through',
    clip: {
      src: new URL('../../assets/sample/follow-through.mp3', import.meta.url).href,
      answerAt: 3.545,
      duration: 10.24,
      waveform: [
        3, 15, 19, 18, 9, 15, 13, 11, 14, 19, 14, 20, 15, 4, 3, 3, 3, 3, 3, 9, 11, 18, 12, 15, 13,
        9, 8, 3, 3, 3, 24, 13, 9, 9, 12, 10, 10, 11, 10, 8, 10, 5, 15, 21, 15, 11, 8, 6, 10, 6, 3,
        3,
      ],
    },
    prompt: 'How did you make sure the issue was resolved?',
    answer: 'I stopped the original delivery, then ',
    key: 'checked his account the next day to make sure he’d only been charged once.',
    score: 82,
    observation: 'Priya checked the payment but didn’t mention calling back.',
    followUp: 'What did you tell the customer after you checked his account?',
  },
];

export function InterviewDemoSection() {
  const [index, setIndex] = useState(0);
  const item = samples[index];
  return (
    <section aria-labelledby="example-heading" className="fh-example r1-section">
      <div className="r1-container">
        <span className="fh-kicker">02 / Interview</span>
        <h2 id="example-heading">
          Hear the answer. <em>See the evidence.</em>
        </h2>
        <ul className="fh-feature-key" aria-label="Interview features">
          <li>
            <AudioLines size={19} aria-hidden="true" />
            Voice or text answers
          </li>
          <li>
            <Highlighter size={18} aria-hidden="true" />
            Transcript highlights
          </li>
          <li>
            <ListChecks size={20} aria-hidden="true" />
            Scores by skill
          </li>
        </ul>
        <div className="fh-conversation">
          <div id="sample-answer">
            <div className="fh-question-controls">
              <strong>
                Question {index + 1} of {samples.length}
              </strong>
              <button
                type="button"
                disabled={!index}
                aria-label="Previous question"
                onClick={() => setIndex(index - 1)}
              >
                <ArrowLeft size={18} />
              </button>
              <button
                type="button"
                disabled={index === samples.length - 1}
                aria-label="Next question"
                onClick={() => setIndex(index + 1)}
              >
                <ArrowRight size={18} />
              </button>
            </div>
            <SampleAudio key={item.skill} clip={item.clip} />
            <div aria-live="polite" aria-atomic="true">
              <div key={item.skill} className="fh-response">
                <h3>{item.prompt}</h3>
                <p>Priya’s answer</p>
                <blockquote>
                  “{item.answer}
                  <mark>{item.key}</mark>
                  {item.after}”
                </blockquote>
              </div>
            </div>
          </div>
          <aside id="sample-scorecard" aria-labelledby="sample-scorecard-heading">
            <div className="fh-review-title">
              <h3 id="sample-scorecard-heading">Priya’s scorecard</h3>
              <span>
                <small>Overall </small>86<small> / 100</small>
              </span>
            </div>
            <div className="fh-ratings">
              {samples.map((question, i) => (
                <button
                  type="button"
                  key={question.skill}
                  aria-pressed={index === i}
                  onClick={() => setIndex(i)}
                >
                  {question.skill} <span>{question.score}</span>
                </button>
              ))}
            </div>
            <div className="fh-review-note" aria-live="polite">
              <strong>{item.skill} · AI feedback</strong>
              <p>{item.observation}</p>
              <strong>Suggested follow-up</strong>
              <p>{item.followUp}</p>
            </div>
            <SectionLink className="fh-text-link fh-answer-link" section="sample-answer">
              Back to answer {index + 1}
            </SectionLink>
          </aside>
        </div>
      </div>
    </section>
  );
}
