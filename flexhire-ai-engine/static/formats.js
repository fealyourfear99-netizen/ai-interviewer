const modeNames = {
  notebook: 'Python notebook',
  whiteboard: 'Whiteboard',
  voice: 'Spoken',
  written: 'Written',
  mcq: 'Single choice',
  multi: 'Multiple select',
  code: 'Coding',
  debug: 'Debugging',
  sql: 'SQL editor',
  repo: 'Repository',
  hybrid: 'Code + explanation',
};
const isChoice = (m) => ['mcq', 'multi'].includes(m);
const codeMode = (m) => ['code', 'debug', 'hybrid'].includes(m);
const workspace = (m) => (codeMode(m) ? 'code' : m === 'repo' ? 'repo' : 'voice');
const exampleTables = {
  orders: [
    { id: 1, customer: 'Asha', amount: 80 },
    { id: 2, customer: 'Nina', amount: 125 },
    { id: 3, customer: 'Asha', amount: 100 },
  ],
};
function predictMode(text, hint = '', base = 'voice') {
  const classify = (value) => {
    const s = value.toLowerCase().replace(/\s+/g, ' ');
    const result = (m, reason, confidence = 'high') => ({ m, reason, confidence });
    if (/^(?:spoken(?: explanation)?|speak|verbal(?: answer)?|oral response|voice)$/.test(s))
      return result('voice', 'Spoken response requested');
    if (
      /^(?:review|inspect|fix|comment on|analyze)\b.{0,45}\b(?:pull request|github (?:project|repository)|pr diff|code diff)\b/.test(
        s,
      )
    )
      return result('repo', 'Source review requested');
    if (/^(?:explain|describe|what is) (?:a )?(?:system design|dataset|notebook|csv)/.test(s))
      return result('voice', 'Concept explanation');
    if (
      /system design|whiteboard|architecture diagram|draw (?:a |an )?|design (?:a |an )?(?:scalable|distributed|system|url shortener|chat app|rate limiter)|design the architecture/.test(
        s,
      )
    )
      return result('whiteboard', 'Architecture or diagram requested');
    if (/multi[- ]file|across (?:two |multiple |several )?files|fix .+ files/.test(s))
      return result('repo', 'Multi-file change');
    if (
      /dataset|\.csv\b|\bcsv\b|jupyter|notebook|exploratory data|analyse (?:the )?data|analyze (?:the )?data|train (?:a |an )?(?:model|classifier)|plot (?:a |the )?chart/.test(
        s,
      )
    )
      return result('notebook', 'Dataset analysis or Python notebook');
    if (/^(?:select all from|select all .+ from)/.test(s)) return result('sql', 'Query output');
    if (
      /select all|choose all|multi(?:ple)?[ -]?(?:select|answer|correct)|all that apply|more than one correct/.test(
        s,
      )
    )
      return result('multi', 'Several choices can be correct');
    if (
      /\bmcqs?\b|multiple choice|single (?:choice|answer)|choose (?:one|the correct)|which of (the following|these)|\ba[).] .+?\bb[).] /.test(
        s,
      )
    )
      return result('mcq', 'One answer from a fixed list');
    if (
      /github\.com\/|(?:review|inspect|analyse|analyze|modify|fix).{0,30}\brepo(?:sitory)?\b|pull request review/.test(
        s,
      )
    )
      return result('repo', 'Requires a source file');
    if (/^(?:explain|describe|discuss|what is) .*(?:sql query|query plan|sql statement)/.test(s))
      return result('voice', 'Concept explanation');
    if (
      /(?:write|return|provide|compose|run|create|give|build).{0,30}\b(sql|select|query|cte)\b|(?:sql|query) (?:query|likh|statement|editor)|^select .+ from /.test(
        s,
      )
    )
      return result('sql', 'A query is expected');
    if (
      /no (?:code|compiler)|without (?:writing )?code|verbally|spoken|voice answer|bol kar/.test(s)
    )
      return result('voice', 'Verbal explanation requested');
    if (
      /(?:debug|fix|correct|repair).{0,40}(?:function|code|implementation|program|bug)|buggy (?:code|function)|debugging task/.test(
        s,
      )
    )
      return result('debug', 'Repair an existing implementation');
    if (/^(?:sql|sqlite|query)$/.test(s)) return result('sql', 'Query output');
    if (/^(?:code|implementation|javascript|function)$/.test(s))
      return result('code', 'Runnable output');
    if (
      /^(?:explain|how would you|describe|discuss|what is)\b/.test(s) &&
      !/(?:and then|then write|and implement)/.test(s)
    )
      return result('voice', 'Concept or approach question');
    const implementation =
      /^given\b.{0,160}\b(array|list|integers?|string|linked list|binary tree|matrix|nums)\b.{0,180}\b(return|compute|find|output)\b/.test(
        s,
      ) ||
      /^(?:solve|implement|complete|code)\b.{0,40}\b(?:leetcode|two sum|dsa|coding problem)\b|^leetcode\s*(?:#|:|\d)/.test(
        s,
      ) ||
      /\bimplement\b|(?:write|build|create|complete|define|code)\b.{0,30}\b(function|algorithm|method|program|code|solution)\b|function solve|code editor|coding (task|challenge)|compiler (?:required|enabled)|(?:code|function) (?:likh|bana)|^two sum\b/.test(
        s,
      );
    if (
      (implementation || /\bcode\b/.test(s)) &&
      /\b(explain|walk through|samjha\w*)\b/.test(s) &&
      /(?:then |and |after |phir |followed by )/.test(s)
    )
      return result('hybrid', 'Implementation followed by reasoning');
    if (implementation) return result('code', 'A runnable implementation is required');
    if (
      /in writing|written|essay|paragraph|draft (?:a|an)|write (?:a|an|your|about)|type (?:a|your)|likh kar/.test(
        s,
      )
    )
      return result('written', 'Written response requested');
    if (
      /(?:^|[.!?] )(explain|what|how|where|why|tell|describe|discuss|compare|when|walk|define|give|name|which|kya|kaise|samjha)\b/.test(
        s,
      )
    )
      return result('voice', 'Concept or experience question');
  };
  return (
    classify(hint.trim()) ||
    classify(text.trim()) || {
      m: base,
      reason:
        base === 'voice'
          ? 'Output unclear. Choose a format to confirm.'
          : 'Based on the chosen workspace',
      confidence: base === 'voice' ? 'low' : 'medium',
    }
  );
}
function syncMode(q, manual) {
  const guess = predictMode(q.text, q.outputHint, q.originalKind || q.kind);
  if (manual !== undefined) {
    q.modeOverride = !!manual;
    q.mode = manual || guess.m;
  }
  if (!q.modeOverride) q.mode = guess.m;
  q.modeConfidence = guess.confidence;
  q.kind = workspace(q.mode);
  if (q.kind === 'code') {
    q.starter ||= starter;
    q.language = 'javascript';
    q.tests ||= [];
  }
  if (isChoice(q.mode)) {
    q.options ||= [];
    if (!q.options.length) q.options = ['', '', '', ''];
    q.correct ||= [];
  }
  if (q.mode === 'sql' && !Object.keys(q.tables || {}).length)
    q.tables = structuredClone(exampleTables);
  if (q.mode === 'repo' && !q.repositoryUrl)
    q.repositoryUrl = q.text.match(/https:\/\/github\.com\/[^\s,]+/)?.[0] || '';
  return guess;
}
function prepareFormat(q) {
  q.originalKind ||= q.kind;
  if (!q.mode && q.kind !== 'voice') {
    const m = predictMode(q.text, q.outputHint, q.kind).m;
    q.mode = workspace(m) === q.kind ? m : q.kind;
    q.modeOverride = workspace(m) !== q.kind;
  }
  syncMode(q);
}
let availableModes = null;
window.addEventListener('DOMContentLoaded', async () => {
  try {
    availableModes = await api('workspaces');
  } catch {
    availableModes = [];
  }
  renderDraft();
});
function formatIssue(q) {
  if (
    availableModes &&
    !availableModes.includes(q.mode || q.kind) &&
    !(q.fallback && availableModes.includes('written'))
  )
    return 'Workspace unavailable. Choose a backup';

  if (!q.mode) return '';
  if (q.modeConfidence === 'low' && !q.modeOverride) return 'Confirm the answer format';
  if (isChoice(q.mode)) {
    const keys = q.options.map((x) => x.trim().toLowerCase());
    if (keys.some((k) => !k) || new Set(keys).size !== keys.length)
      return 'Enter distinct answer choices';
    if (
      q.mode === 'mcq'
        ? q.correct.length !== 1
        : q.correct.length < 2 || q.correct.length >= keys.length
    )
      return 'Check the answer key';
  }
  if (codeMode(q.mode) && (!q.tests?.length || !q.starter)) return 'Add starter code and tests';
  if (q.mode === 'debug' && !/\b(return|throw|for|while|if)\b/.test(q.starter))
    return 'Provide a buggy implementation';
  if (q.mode === 'repo' && !q.repo) return 'Analyze the repository';
  if (q.mode === 'sql' && !q.tableConfirmed) return 'Review the SQL sample tables';
  return '';
}
function formatProblem() {
  for (const [i, q] of state.items.entries()) {
    const problem = formatIssue(q);
    if (problem) return 'Q' + (i + 1) + ' · ' + problem + ' in Edit.';
  }
  return '';
}
function formatControls(q) {
  return (
    '<div class="formatPanel"><label>Answer format<select id="kind"><option value="" ' +
    (!q.modeOverride ? 'selected' : '') +
    '>Automatic</option>' +
    Object.entries(modeNames)
      .map(
        ([m, t]) =>
          '<option value="' +
          m +
          '" ' +
          (q.modeOverride && m === q.mode ? 'selected' : '') +
          '>' +
          t +
          '</option>',
      )
      .join('') +
    '</select></label><p id="prediction" aria-live="polite"></p>' +
    field(
      'Expected output · shown to candidate',
      'outputHint',
      q.outputHint || '',
      'text',
      'maxlength="240" placeholder="e.g. Write a SQL query"',
    ) +
    btn('askMode', 'Check format with AI', 'Sparkles', 'outline') +
    (!state.jd ? field('Skill ID', 'skill', q.skillId || 'core', 'text', 'maxlength="60"') : '') +
    '</div>'
  );
}
function describeMode(q, guess) {
  $('#prediction').textContent =
    (q.modeOverride
      ? 'Recruiter choice · ' + modeNames[q.mode]
      : 'Suggested · ' + modeNames[q.mode] + ' · ' + guess.confidence + ' confidence') +
    ' · ' +
    (q.modeOverride ? 'Automatic detection paused' : guess.reason);
}
function modeExtras(q) {
  if (q.mode === 'notebook')
    return (
      '<label>Starter CSV · optional<input type="file" id="seedCSV" accept=".csv"></label><textarea id="seedData" rows="4" maxlength="25000" placeholder="Paste sample CSV or let the candidate load a file">' +
      esc(q.dataset || '') +
      '</textarea>'
    );
  if (q.mode === 'whiteboard')
    return '<p>Includes movable shapes, connectors, labels and undo. Use Preview to test the canvas.</p>';

  if (q.mode === 'sql')
    return (
      '<label>Sample tables · JSON<textarea rows="7" id="sampleTables" spellcheck="false">' +
      esc(q.tableDraft ?? JSON.stringify(q.tables, null, 2)) +
      '</textarea></label><p>Review or replace the example data. Candidates can run read-only SQLite queries on these rows.</p>'
    );
  if (q.mode === 'hybrid')
    return '<p>After submitting code the candidate explains their approach and complexity. Both parts share one score.</p>';
  if (q.mode === 'debug')
    return '<p>Paste the buggy implementation in Starter code. Add a test that exposes the defect.</p>';
  if (!isChoice(q.mode)) return '';
  return (
    '<div class="choiceSetup"><strong>Answer key · recruiter only</strong><p>Mark ' +
    (q.mode === 'multi'
      ? 'all correct options. Keep one incorrect option.'
      : 'one correct option.') +
    '</p>' +
    q.options
      .map(
        (x, i) =>
          '<div class="answerRow"><input name="key" type="' +
          (q.mode === 'mcq' ? 'radio' : 'checkbox') +
          '" aria-label="Correct ' +
          (i + 1) +
          '" ' +
          (q.correct.includes(i) ? 'checked' : '') +
          '><input type="text" maxlength="500" aria-label="Option ' +
          (i + 1) +
          '" value="' +
          esc(x) +
          '" placeholder="Option ' +
          (i + 1) +
          '">' +
          ib('removeOption', 'Remove option ' + (i + 1), 'X', i) +
          '</div>',
      )
      .join('') +
    btn('addOption', 'Add option', 'Plus') +
    btn('makeChoices', 'Suggest with AI', 'Sparkles', 'outline') +
    '</div>'
  );
}
function readFormat(q) {
  q.fallback = !!$('#backup')?.checked;
  if ($('#seedData')) q.dataset = $('#seedData').value;

  q.outputHint = $('#outputHint').value.trim();
  if ($('#skill')) q.skillId = $('#skill').value.trim() || 'core';
  if ($('#sampleTables')) q.tableDraft = $('#sampleTables').value;
  if ($('.choiceSetup')) {
    const rows = [...dialog.querySelectorAll('.answerRow')];
    q.options = rows.map((row) => row.children[1].value.trim());
    q.correct = rows.flatMap((row, i) => (row.children[0].checked ? [i] : []));
  }
}
function bindFormat(q) {
  if ($('#seedCSV'))
    $('#seedCSV').onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      if (f.size > 25000 || !f.name.toLowerCase().endsWith('.csv'))
        return toast('Choose a CSV under 25 KB');
      $('#seedData').value = await f.text();
    };

  describeMode(q, predictMode(q.text, q.outputHint, q.originalKind));
  $('#kind').onchange = (e) => {
    collect();
    syncMode(q, e.target.value);
    drawEditor();
  };
  const update = (e) => {
    const el = e.target,
      pos = el.selectionStart;
    if (el.id === 'question' && $('#expectedAnswer').value === q.expectedAnswer)
      $('#expectedAnswer').value = '';
    const old = q.mode;
    collect();
    const guess = syncMode(q);
    if (old === q.mode) {
      describeMode(q, guess);
      return;
    }
    if (q.mode === 'repo' && !editor.url) editor.url = q.repositoryUrl;
    drawEditor();
    const next = $('#' + el.id);
    next.focus();
    next.setSelectionRange(pos, pos);
  };
  $('#question').oninput = update;
  $('#outputHint').oninput = update;
}
async function choiceAction(action, i) {
  collect();
  const q = editor.item;
  if (action === 'makeChoices') {
    if (q.text.length < 3) throw Error('Write the question first.');
    if (q.options.some(Boolean) && !confirm('Replace these options with a new suggestion?')) return;
    const result = await api('formats/choices', {
      role: state.role,
      text: q.text,
      mode: q.mode,
      difficulty: q.difficulty,
    });
    q.options = result.options;
    q.correct = result.correct;
  } else if (action === 'addOption') {
    if (q.options.length >= 8) throw Error('Up to eight choices.');
    q.options.push('');
  } else {
    if (q.options.length <= 2) throw Error('Keep at least two choices.');
    q.options.splice(i, 1);
    q.correct = q.correct.filter((j) => j !== i).map((j) => (j > i ? j - 1 : j));
  }
  drawEditor();
}
async function validateFormat(q) {
  if (q.mode === 'sql') {
    try {
      q.tables = JSON.parse(q.tableDraft);
    } catch {
      throw Error('Use valid JSON for sample tables.');
    }
    await api('formats/sql', { tables: q.tables, sql: 'SELECT 1' });
    delete q.tableDraft;
    q.tableConfirmed = true;
  }
  const issue = formatIssue(q);
  if (issue) throw Error(issue + '.');
}

async function checkModeWithAI() {
  collect();
  const q = editor.item;
  if (q.text.length < 3) throw Error('Write a question first.');
  const req = { text: q.text, outputHint: q.outputHint };
  const result = await api('formats/recommend', req);
  if ($('#question').value.trim() !== req.text || $('#outputHint').value.trim() !== req.outputHint)
    throw Error('Question changed. Retry the format check.');
  if (
    !confirm(
      modeNames[result.mode] +
        ' · ' +
        result.confidence +
        ' confidence\n' +
        result.reason +
        '\nUse this format?',
    )
  )
    return;
  syncMode(q, result.mode);
  q.modeConfidence = result.confidence;
  drawEditor();
}
