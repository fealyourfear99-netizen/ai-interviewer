// The only configuration a model can suggest here is a list of known tools.
function builderMarkup(q) {
  return `<section class="wbBuilder">
 <div class="wbTitle"><b>Workspace tools</b><small id="wbCount"></small></div>
 <div class="wbChoices">${Object.entries(benchLabels)
   .map(
     ([id, label]) =>
       `<label><input type="checkbox" value="${id}" ${q.tools.includes(id) ? 'checked' : ''}>${label}</label>`,
   )
   .join('')}</div>
 <label class="seed" ${q.tools.includes('sheet') ? '' : 'hidden'}>Starting data · optional
 <textarea rows="3" maxlength="1750" placeholder="North, 120&#10;South, 90">${esc((q.seedRows || []).map((row) => row.join(', ')).join('\n'))}</textarea>
 <small>One label and number per line. Candidates can edit up to 20 rows.</small></label>
 <div class="wbTitle"><button type="button" class="outline" id="previewTools">Preview workspace</button><span id="wbState" role="status"></span></div>
 <dialog id="wbPreview" aria-label="Candidate preview"></dialog></section>`;
}
function refreshApproval(q) {
  const root = $('.wbBuilder');
  if (!root) return;
  $('#wbCount').textContent = q.tools.length + ' selected';
  $('#wbState').textContent = layoutIssue(q) ? 'Review required' : 'Approved';
  $('#wbPreview').close();
  $('#wbPreview').replaceChildren();
}
function bindBuilder(q) {
  $('#combine').onclick = () => {
    collect();
    syncMode(q, 'workspace');
    drawEditor();
    $('.wbBuilder').scrollIntoView({ block: 'nearest' });
  };
  const root = $('.wbBuilder');
  if (!root) return;
  refreshApproval(q);
  const seed = root.querySelector('.seed');
  const choices = [...root.querySelectorAll('.wbChoices input')];
  root.querySelector('.wbChoices').onchange = (e) => {
    const field = (id) => choices.find((c) => c.value === id);
    if (e.target === field('chart') && e.target.checked) field('sheet').checked = true;
    if (!field('sheet').checked) field('chart').checked = false;
    q.tools = choices.filter((el) => el.checked).map((el) => el.value);
    q.modeOverride = true;
    $('#kind').value = 'workspace';
    seed.hidden = !field('sheet').checked;
    seed.querySelector('textarea').oninput();
    describeMode(q, predictMode(q.text, q.outputHint));
  };
  seed.querySelector('textarea').oninput = () => {
    q.seedRows = seed.hidden
      ? []
      : seed
          .querySelector('textarea')
          .value.split('\n')
          .filter((x) => x.trim())
          .map((line) => line.split(',').map((x) => x.trim()));
    refreshApproval(q);
  };
  $('#previewTools').onclick = () => {
    collect();
    refreshApproval(q);
    const error = $('#wbState');
    if (q.text.length < 3) {
      error.textContent = 'Write your question first.';
      return;
    }
    if (q.tools.length < 2) {
      error.textContent = 'Select at least two tools.';
      return;
    }
    if (
      q.seedRows?.length > 20 ||
      q.seedRows?.some(
        (row) => row.length !== 2 || !row[0] || row[0].length > 60 || !cellNumber.test(row[1]),
      )
    ) {
      error.textContent = 'Check each label and number. Maximum 20 rows.';
      return;
    }
    const snapshot = layoutKey(q);
    const preview = $('#wbPreview');
    preview.innerHTML = `<div class="wbPreviewBar"><button id="backToEditor" type="button" class="outline">Back to editor</button><span>Preview answers are discarded.</span>
    <button id="approveTools" class="primary" type="button">Approve workspace</button></div>
    <div class="wbPreviewContent"><div class="wbPreviewHead"><small>Candidate preview</small><h3>${esc(q.text)}</h3>${esc(q.outputHint || '')}
    <div class="wbPath">${q.tools.map((t) => ' <button type="button" data-jump="' + esc(t) + '">' + esc(benchLabels[t]) + '</button>').join('')}</div></div>
    ${benchMarkup(q, true)}</div>`;
    mountBench(preview, q);
    $('#approveTools').onclick = () => {
      collect();
      if (layoutKey(q) !== snapshot) return refreshApproval(q);
      q.layoutApproval = snapshot;
      q.modeOverride = true;
      $('#kind').value = 'workspace';
      describeMode(q, predictMode(q.text, q.outputHint));
      refreshApproval(q);
      root.scrollIntoView({ block: 'nearest' });
    };
    $('#backToEditor').onclick = () => preview.close();
    preview.onclose = () => {
      if (!preview.open) preview.replaceChildren();
    };
    preview.showModal();
  };
}
// Limit automatic AI calls to finished ambiguous prompts. A late reply can never
// replace a recruiter edit, an existing approval or another question.
function suggestWorkspace(q) {
  if (
    q.modeOverride ||
    q.modeConfidence !== 'low' ||
    q.text.length < 12 ||
    ['Connecting', 'Manual', 'Offline'].includes(model)
  )
    return;
  const text = q.text,
    outputHint = q.outputHint,
    key = JSON.stringify([text, outputHint]);
  if (editor.proposedFor === key) return;
  editor.proposedFor = key;
  const slot = $('#prediction');
  slot.textContent = 'Checking possible tools…';
  api('formats/recommend', { text, outputHint })
    .then((result) => {
      if (
        !slot.isConnected ||
        !dialog.open ||
        editor?.item !== q ||
        q.modeOverride ||
        q.text !== text ||
        q.outputHint !== outputHint
      )
        return;
      if (result.mode !== 'workspace' || result.confidence === 'low') {
        describeMode(q, predictMode(text, outputHint));
        return;
      }
      collect();
      q.tools = result.tools;
      syncMode(q, 'workspace');
      q.modeConfidence = result.confidence;
      drawEditor();
      $('#prediction').textContent =
        'AI suggestion · ' + result.reason + ' · Preview before approval';
      $('.wbBuilder').scrollIntoView({ block: 'nearest' });
    })
    .catch(() => {
      if (slot.isConnected && editor?.item === q && !q.modeOverride)
        describeMode(q, predictMode(q.text, q.outputHint));
    });
}
