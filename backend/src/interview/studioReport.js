// Keep the exact response in the encrypted attempt. Render only the candidate's own work here.
function diagramAnswer({ nodes, edges }) {
  const names = new Map(nodes.map((node) => [node.id, node.text]));
  return [
    'Diagram',
    ...names.values(),
    ...edges.map(([a, b]) => names.get(a) + ' → ' + names.get(b)),
  ].join('\n');
}

function displayAnswer(response) {
  if (!response.answer) return response.answer;
  if (['whiteboard', 'notebook'].includes(response.mode)) {
    try {
      const work = JSON.parse(response.answer);
      if (response.mode === 'whiteboard')
        return [diagramAnswer(work), work.notes].filter(Boolean).join('\n\n');
      const cells = work.cells.map((cell, i) =>
        ['Cell ' + (i + 1), cell, work.results?.[i] && 'Output\n' + work.results[i]]
          .filter(Boolean)
          .join('\n'),
      );
      return (
        [work.notes, ...cells, work.csv && 'Submitted CSV\n' + work.csv]
          .filter(Boolean)
          .join('\n\n') || response.answer
      );
    } catch {
      return response.answer;
    }
  }
  if (response.mode === 'repo') {
    try {
      const { notes, files } = JSON.parse(response.answer);
      const excerpts = Object.entries(files).map(([path, text]) => path + '\n' + text);
      return [notes, ...excerpts].filter(Boolean).join('\n\n') || response.answer;
    } catch {
      return response.answer;
    }
  }
  if (response.mode !== 'workspace') return response.answer;
  try {
    const { sheet, chart, diagram, email, notes, voice } = JSON.parse(response.answer);
    const sections = [];
    if (sheet)
      sections.push(
        ['Spreadsheet', ...sheet.map(([label, value]) => label + ' · ' + value)].join('\n'),
      );
    if (chart) sections.push(chart === 'line' ? 'Line chart' : 'Bar chart');
    if (diagram) sections.push(diagramAnswer(diagram));
    if (email) sections.push(['Email draft', email.subject, email.message].join('\n'));
    if (notes) sections.push('Written response\n' + notes);
    if (voice) sections.push('Spoken explanation\n' + voice);
    return sections.join('\n\n') || response.answer;
  } catch {
    return response.answer;
  }
}

// Raw marks can be negative when a recruiter configures wrong-answer deductions.
// Normalize only the published percentage. An ungraded answer must stay pending.
export function studioPercentage(value) {
  return Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value))) : null;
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
