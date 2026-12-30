// Keep the exact response in the encrypted attempt. Render only the candidate's own work here.
function displayAnswer(response) {
  if (response.mode !== 'workspace' || !response.answer) return response.answer;
  try {
    const { sheet, chart, diagram, email, notes, voice } = JSON.parse(response.answer);
    const sections = [];
    if (sheet)
      sections.push(
        ['Spreadsheet', ...sheet.map(([label, value]) => label + ' · ' + value)].join('\n'),
      );
    if (chart) sections.push(chart === 'line' ? 'Line chart' : 'Bar chart');
    if (diagram) {
      const names = new Map(diagram.nodes.map((node) => [node.id, node.text]));
      const links = diagram.edges.map(([a, b]) => names.get(a) + ' → ' + names.get(b));
      sections.push(['Diagram', ...names.values(), ...links].join('\n'));
    }
    if (email) sections.push(['Email draft', email.subject, email.message].join('\n'));
    if (notes) sections.push('Written response\n' + notes);
    if (voice) sections.push('Spoken explanation\n' + voice);
    return sections.join('\n\n') || response.answer;
  } catch {
    return response.answer;
  }
}

export function studioEvaluations(responses, outcomes = {}) {
  return responses.map((response) => {
    const id = response.questionId;
    const result =
      id && !response.insufficient && Object.hasOwn(outcomes, id) ? outcomes[id] : null;
    return {
      question: response.question,
      candidate_answer: displayAnswer(response),
      coverage_score: result === 'correct' ? 100 : result === 'incorrect' ? 0 : null,
      covered_points: [],
      missing_points: [],
    };
  });
}
