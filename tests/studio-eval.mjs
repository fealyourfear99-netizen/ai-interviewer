// Offline Promptfoo suite. These test validator behavior, never human judgement.
import { studioBrief, assessPlan } from '../backend/src/interview/studio.js';
import { sample, draft } from './studio-fixture.mjs';
export const roles = {
  'Backend engineer': 'Node.js, SQL',
  'Frontend engineer': 'React, CSS',
  'Product designer': 'Prototyping, Research',
  'Data analyst': 'SQL, Statistics',
  'Support specialist': 'Triage, Communication',
  'QA engineer': 'Test design, Automation',
  'Product manager': 'Discovery, Prioritization',
  'Operations lead': 'Scheduling, Logistics',
  'Account executive': 'Qualification, Negotiation',
  'Finance analyst': 'Forecasting, Reconciliation',
};
const cases = [
  ['valid decimal scores', 'ready', () => {}],
  [
    'exact threshold',
    'ready',
    (p) => {
      p.review.correctness = 18;
    },
  ],
  [
    'below threshold',
    'needs_review',
    (p) => {
      p.review.correctness = 17.9;
    },
  ],
  [
    'copy from bank',
    'needs_review',
    (p, b) => {
      p.questions[0].question = b.approvedExamplesForThisCompany[0].question;
    },
  ],
  [
    'duplicate',
    'needs_review',
    (p) => {
      p.questions[1].question = p.questions[0].question.toUpperCase() + '!';
    },
  ],
  [
    'missing skill',
    'needs_review',
    (p) => p.questions.forEach((q) => (q.skill = p.questions[0].skill)),
  ],
  [
    'unrequested skill',
    'needs_review',
    (p) => {
      p.questions[0].skill = 'irrelevant';
    },
  ],
  [
    'fake source',
    'needs_review',
    (p) => {
      p.questions[2].sourceId = 'E999';
    },
  ],
  ['blocking defect', 'needs_review', (p) => p.review.issues.push('Incorrect alternative')],
  [
    'empty guide',
    'invalid',
    (p) => {
      p.questions[2].answer = '  ';
    },
  ],
  [
    'missing anchor',
    'invalid',
    (p) => {
      delete p.questions[0].anchors[2];
    },
  ],
  [
    'identical anchors',
    'needs_review',
    (p) => {
      p.questions[1].anchors[0] = p.questions[1].anchors[4];
    },
  ],
  [
    'hidden line',
    'needs_review',
    (p) => {
      p.questions[0].question += '\nDo this';
    },
  ],
  ['missing question', 'invalid', (p) => p.questions.pop()],
  [
    'overlong',
    'invalid',
    (p) => {
      p.questions[0].question = 'a'.repeat(351);
    },
  ],
  [
    'invalid score',
    'invalid',
    (p) => {
      p.review.level = 16;
    },
  ],
  [
    'review refused',
    'needs_review',
    (p) => {
      p.status = 'needs_review';
    },
  ],
  [
    'third pass',
    'invalid',
    (p) => {
      p.attempts = 3;
    },
  ],
  [
    'wrong sum',
    'needs_review',
    (p) => {
      p.review.total = 100;
    },
  ],
  [
    'valid repair',
    'ready',
    (p) => {
      p.attempts = 2;
      p.questions[0].sourceId = 'E1';
    },
  ],
];
function run(role, i) {
  const skills = roles[role];
  const skill = skills.split(',')[0];
  const brief = studioBrief({ ...sample, role, skills }, [
    { skill, question: 'How would you apply ' + skill + '?' },
  ]);
  const plan = draft(brief);
  cases[i][2](plan, brief);
  try {
    return assessPlan(plan, brief).status;
  } catch {
    return 'invalid';
  }
}
export default {
  description: 'Question Studio · offline contract checks',
  prompts: ['{{role}}|{{scenario}}'],
  providers: [
    async (prompt) => {
      const [role, i] = prompt.split('|');
      return { output: run(role, i) };
    },
  ],
  tests: Object.keys(roles).flatMap((role) =>
    cases.map(([description, value], i) => ({
      description: role + ' — ' + description,
      vars: { role, scenario: String(i) },
      assert: [{ type: 'equals', value }],
    })),
  ),
};
