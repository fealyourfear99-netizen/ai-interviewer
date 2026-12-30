const studio = parent.gallery,
  index = Number(frameElement.dataset.index),
  q = studio.task(index),
  mode = q.mode;
toolHelp.voice = 'Listen to the question. Record and play back your answer, or type below.';
roomInstructions.voice = toolHelp.voice;
roomInstructions.roleplay =
  'Answer the customer by voice or text. Check your first response to get a follow-up.';
roomInstructions.notebook =
  'Edit the Python cells, then choose Run all. Use chart(labels, values) to plot the CSV data and add your interpretation.';
function response() {
  switch (mode) {
    case 'voice':
    case 'roleplay':
      return '<h3>Your response</h3><textarea id="answer" aria-label="Your response" placeholder="Or type your response…" maxlength="6000" rows="7"></textarea>';
    case 'code':
    case 'debug':
    case 'hybrid':
    case 'sql':
      return (
        (mode === 'sql' ? sampleTables(q) : '') +
        editorFields(q) +
        (mode === 'hybrid'
          ? '<h3>Explain your solution</h3><textarea id="explanation" aria-label="Explanation" placeholder="Or type your explanation…"></textarea>'
          : '')
      );
    default:
      return responseFields(q);
  }
}
function practice() {
  let bench, passed, hasResponse, hasReply;
  const data = {};
  if (mode === 'workspace') {
    document.body.insertAdjacentHTML('afterbegin', benchPreview(q));
    bench = mountBench(document.body, q);
    const field = $('[aria-label="Transcript preview"]');
    if (field) {
      field.previousElementSibling.remove();
      hasResponse = voiceControls(field, q.text);
    }
    if (index === 9) previewBar();
  } else {
    document.body.insertAdjacentHTML(
      'afterbegin',
      `<div class="wbPreviewContent"><div class="wbPreviewHead"><small>${icons[q.icon]} ${esc(roomModes[mode].label)}</small><h3>${esc(q.text)}</h3>${roomGuide(mode)}</div><div class="bench demo">${response()}</div></div>`,
    );
    if (q.diff)
      data.files = {
        ...q.files,
        'src/cart.js': q.files['src/cart.js'].replace('subtotal + discount', 'subtotal - discount'),
      };
    if (mode === 'notebook')
      data.cells = [
        'print(rows[:3])',
        'chart([r["region"] for r in rows], [float(r["sales"]) for r in rows])',
      ];
    if (advanced(mode)) {
      mountLab(q, data, () => {
        if ($('#review')) showInfo('Practice draft · No submission');
      });
      if (q.diff) $('#changes').click();
    }
    if ($('#runTask')) passed = exercises(q);
    if (mode === 'custom' || mode === 'email') mountParts();
    if (mode === 'voice' || mode === 'roleplay' || mode === 'hybrid')
      hasResponse = voiceControls(
        $('#explanation') || $('#answer'),
        mode === 'hybrid' ? 'Explain how your solution handles boundary cases.' : q.text,
      );
    if (mode === 'written') {
      const answer = $('#answer');
      answer.insertAdjacentHTML('afterend', '<small id="words">0 words</small>');
      answer.oninput = () =>
        ($('#words').textContent = (answer.value.match(/\S+/g) || []).length + ' words');
    }
  }
  $('.wbPreviewHead').insertAdjacentHTML(
    'beforeend',
    '<div class="footnote">' +
      icons.Info +
      '<span>Practice only. Changes stay in this tab until refresh.</span></div>',
  );
  const area = $('.wbPreviewContent>.bench');
  area.insertAdjacentHTML(
    'beforeend',
    '<div id="review"><span role="status">No answer will be submitted.</span><button class="primary" type="button">' +
      icons.Check +
      'Check response</button></div>',
  );
  const statusText = $('#review span');
  function showInfo(text, error = false) {
    statusText.textContent = text;
    statusText.dataset.error = error;
  }
  area.oninput = () => showInfo('Practice draft · No submission');
  $('#review button').onclick = () => {
    let problem = bench?.issue();
    if (!problem && hasResponse && !hasResponse())
      problem = 'Stop recording and check your audio, or type your response.';
    if (mode === 'repo' && !$('#answer').value.trim())
      problem = 'Include your review notes and test plan.';
    if (mode === 'repo' && JSON.stringify(data.files) === JSON.stringify(q.files))
      problem = 'Edit the invoice code and review the changes first.';
    if (['written', 'whiteboard', 'notebook'].includes(mode) && !$('#answer').value.trim())
      problem = 'Write your response first.';
    if (mode === 'whiteboard' && !data.edges.length) problem = 'Link two components using Arrow.';
    if (mode === 'notebook' && ($('.kernelStatus').textContent !== 'Run complete' || !$('.plot')))
      problem = 'Run your cells and plot the data with chart().';
    if (passed && !passed())
      problem =
        mode === 'sql'
          ? 'Run a query that returns the total amount.'
          : 'Run and pass the sample tests first.';
    if (mode === 'roleplay' && !problem) {
      if (!hasReply) {
        $('#review').insertAdjacentHTML(
          'beforebegin',
          '<div class="prompt">' +
            esc(q.reply) +
            '</div><textarea id="reply" aria-label="Customer follow-up" placeholder="Or type your reply…" maxlength="6000"></textarea>',
        );
        hasReply = voiceControls($('#reply'), q.reply);
        $('#reply').focus();
        return showInfo('Respond to the customer’s follow-up.');
      }
      if (!hasReply()) problem = 'Finish your reply to the follow-up.';
    }
    if (mode === 'email' || mode === 'custom') {
      const missing = [...area.querySelectorAll('[required]')].find(
        (f) => !f.value.trim() || !f.checkValidity(),
      );
      if (missing) {
        missing.focus();
        problem = 'Complete each required field with a valid value.';
      }
    }
    if (mode === 'mcq' || mode === 'multi') {
      const checked = [...area.querySelectorAll(':checked')].map((v) => Number(v.value));
      if (!checked.length) problem = 'Choose an answer first.';
      else if (checked.join(',') !== q.correct.join(',')) problem = 'Try again. ' + q.hint;
      else return showInfo('Correct. ' + q.why);
    }
    showInfo(
      problem ||
        (passed && mode !== 'hybrid'
          ? 'Correct for the sample data.'
          : 'Required fields complete. This practice check does not grade your answer.'),
      !!problem,
    );
  };
}
if (mode === 'editor') composer();
else practice();
