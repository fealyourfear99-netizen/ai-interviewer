function composer() {
  const draft = studio.draft();
  document.body.innerHTML = `<div class="wbPreviewContent">
 <div class="wbPreviewHead"><small>${icons.SquarePen} Recruiter studio</small><h3>Build a question</h3>
 <p>Set the task, choose the tools and try the candidate experience before approving.</p>
 <details class="roomGuide"><summary>${icons.BookOpen}How to use${icons.ChevronDown}</summary><p>Charts use spreadsheet rows. Include at least one way to respond. Your draft and approval stay here until refresh.</p></details>
 </div><form class="bench demo"><label>Question<textarea id="question" rows="3" maxlength="1600" required>${esc(draft.text)}</textarea></label>
 <div class="pair"><label>Minutes<input type="number" min="1" max="180" value="${draft.minutes}" id="minutes" required></label><label>Marks<input type="number" min="1" max="100" value="${draft.marks}" id="marks" required></label></div>
 <fieldset><legend>Candidate tools</legend><div class="toolPicker">${Object.keys(benchLabels)
   .map(
     (t) =>
       `<label><input type="checkbox" value="${t}" ${draft.tools.includes(t) ? 'checked' : ''}>${icons[toolIcons[t]]}${benchLabels[t]}</label>`,
   )
   .join('')}</div></fieldset>
 <label id="seed">Starting rows · one label and number per line<textarea rows="4" maxlength="1600">${esc(draft.seedRows.map((row) => row.join(', ')).join('\n'))}</textarea></label>
 <div class="formActions"><button type="button" class="outline" id="save">${icons.Save} Save draft</button><button type="submit" class="primary">${icons.Eye} Preview draft</button></div><p id="saveState" role="status"></p>
 </form></div>`;
  const state = $('#saveState'),
    form = $('form'),
    sheet = $('[value="sheet"]'),
    chart = $('[value="chart"]');
  function sync() {
    $('#seed').hidden = !sheet.checked;
  }
  sync();
  let dirty = false;
  window.displayApproval = () => {
    if (dirty) return;
    state.textContent = studio.draft().approved
      ? 'Approved for practice'
      : 'Draft saved in this tab.';
  };
  if (draft.approved) displayApproval();
  form.oninput = (e) => {
    dirty = true;
    if (e.target === chart && chart.checked) sheet.checked = true;
    if (e.target === sheet && !sheet.checked) chart.checked = false;
    sync();
    state.textContent = 'Unsaved changes. Preview to review this version.';
  };
  function save() {
    if (!form.reportValidity()) return false;
    const tools = Array.from(form.querySelectorAll(':checked'), (el) => el.value);
    const text = $('#question').value.trim();
    const rows = $('#seed textarea')
      .value.trim()
      .split('\n')
      .map((row) => row.split(',').map((v) => v.trim()));
    if (!text) state.textContent = 'Write a question first.';
    else if (!tools.some((t) => !['chart', 'calculator'].includes(t)))
      state.textContent = 'Choose a tool that captures a response.';
    else if (
      sheet.checked &&
      (rows.length < (chart.checked ? 2 : 1) ||
        rows.length > 12 ||
        rows.some((r) => r.length !== 2 || !r[0] || r[0].length > 60 || !cellNumber.test(r[1])))
    )
      state.textContent = 'Use up to 12 rows like North, 120. Charts need at least two rows.';
    else {
      const next = {
        text,
        tools,
        minutes: $('#minutes').valueAsNumber,
        marks: $('#marks').valueAsNumber,
        seedRows: sheet.checked ? rows : draft.seedRows,
      };
      const old = studio.draft();
      if (Object.keys(next).some((k) => JSON.stringify(next[k]) !== JSON.stringify(old[k])))
        studio.save(next);
      dirty = false;
      displayApproval();
      return true;
    }
    return false;
  }
  $('#save').onclick = save;
  form.onsubmit = (e) => {
    e.preventDefault();
    if (save()) studio.preview();
  };
}
function previewBar() {
  document.body.insertAdjacentHTML(
    'afterbegin',
    `<div class="practiceBar"><button class="outline" id="edit">${icons.ArrowLeft}Back to editor</button><span>${q.minutes} min · ${q.marks} marks · Practice only</span><button class="primary" id="approve">${icons.Check}Approve workspace</button></div>`,
  );
  $('#edit').onclick = studio.edit;
  const approve = $('#approve');
  const approved = () => {
    approve.disabled = true;
    approve.innerHTML = icons.Check + 'Approved';
  };
  if (q.approved) approved();
  approve.onclick = () => {
    studio.approve();
    approved();
  };
}
