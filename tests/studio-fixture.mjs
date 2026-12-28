export const sample = {
  role: 'Backend engineer',
  level: 'Mid-level',
  skills: 'Node.js, SQL',
  duties: 'Build parcel tracking APIs and diagnose slow shipment queries.',
  companyContext: 'A fictional courier service',
};
export function draft(brief) {
  return {
    status: 'ready',
    attempts: 1,
    questions: ['tracking', 'logging', 'retries', 'validation', 'delivery', 'indexing'].map(
      (topic, i) => ({
        question: 'How would you test ' + topic + '?',
        skill: brief.skills[i % brief.skills.length],
        answer: 'Reference for ' + topic,
        alternative: 'Alternative ' + topic,
        mistake: 'Wrong ' + topic,
        anchors: { 0: 'No evidence', 2: 'Some', 4: 'Complete' },
        sourceId: 'original',
      }),
    ),
    review: {
      relevance: 25,
      correctness: 24.5,
      level: 14,
      practicality: 14,
      clarity: 10,
      uniqueness: 9,
      issues: [],
      notes: ['Check the context'],
    },
  };
}
