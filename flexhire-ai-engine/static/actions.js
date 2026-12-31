function show(t) {
  document.body.classList.toggle('view', t !== 'chat');
  document.body.classList.remove('draftView');
  if (t === 'chat') $('#stage').replaceChildren();
  renderScreen();
  if (t === 'chat') {
    $('#chat').scrollTop = $('#chat').scrollHeight;
    input.focus();
  }
}
function fail(e) {
  if (dialog.open) $('#error').textContent = e.message;
  else toast(e.message);
}
async function pending(task, button, description) {
  if (busy) return;
  busy = true;
  notice = description;
  const html = button?.innerHTML;
  if (button) {
    button.disabled = true;
    button.textContent = description;
  }
  if (!dialog.open) renderChat();
  try {
    await task();
  } catch (e) {
    fail(e);
  } finally {
    busy = false;
    if (button) {
      button.innerHTML = html;
      button.disabled = false;
    }
    render();
  }
}
function selectExample(t) {
  input.value = t;
  input.focus();
  $('.send').disabled = false;
}
async function submit(text) {
  if (busy || !text.trim()) return;
  window.speechSynthesis?.cancel();
  pendingText = text;
  await pending(
    async () => {
      try {
        await send(text.trim());
      } catch (error) {
        if (!window.websiteCall || websiteMode !== 'builder' || dialog.open) throw error;
        // A transient toast can disappear before a recruiter sees why the turn stopped.
        if (state.history.at(-1)?.[1] !== error.message) {
          if (input.value.trim() === text.trim()) message(text.trim(), 'user');
          message(error.message || 'I couldn’t process that message. Please try again.');
        }
      }
    },
    null,
    'Thinking…',
  );
  pendingText = '';
  if (!dialog.open && innerWidth > 760) input.focus();
}
$('#send').onsubmit = (e) => {
  e.preventDefault();
  submit(input.value);
};
input.oninput = () => ($('.send').disabled = !input.value.trim());
input.onkeydown = (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    submit(input.value);
  }
};
dialog.oncancel = (e) => {
  if (busy) e.preventDefault();
};
document.onclick = async (e) => {
  const b = e.target.closest('button[data-action]');
  if (!b) {
    toggleMenu(false);
    return;
  }
  if (busy) return;
  const a = b.dataset.action,
    i = Number(b.dataset.index);
  if (a === 'menu') {
    toggleMenu();
    return;
  }
  toggleMenu(false);
  if (a !== 'listen') window.speechSynthesis?.cancel();
  try {
    switch (a) {
      case 'scenarios':
        return pending(openScenarioBuilder, b, 'Reading brief…');
      case 'createScenarios':
        return pending(createScenarios, b, 'Preparing questions…');
      case 'quality':
        return qualityReview();
      case 'attachPDF':
        return importBrief(true);
      case 'checkJD':
        return;
      case 'coverage':
        return showCoverage();
      case 'importBrief':
        return importBrief();
      case 'useBrief':
        useBrief();
        break;
      case 'memory':
        return modal(
          'Draft memory',
          '<p>Keep up to 250 edit notes in this browser. Relevant notes may be shared with the configured AI. Practice answers stay outside memory.</p>',
          btn('close', 'Cancel') +
            btn('memorySwitch', state.memoryOff ? 'Enable memory' : 'Clear notes and turn off'),
        );
      case 'memorySwitch':
        if (!state.memoryOff) await memoryAccess(() => null);
        state.memoryOff = !state.memoryOff;
        state.summary = '';
        dialog.close();
        break;
      case 'rubric':
        return showRubric(i);
      case 'dictate':
        return dictate(b);
      case 'probe':
        busy = true;
        b.disabled = true;
        try {
          await askProbe(state.items[index]);
        } finally {
          busy = false;
          b.disabled = false;
        }
        return;
      case 'clearPractice':
        rehearsals.delete(state.items[index].id);
        renderScreen();
        return;
      case 'createVerified':
        return pending(createVerified, b, 'Checking solution…');
      case 'verifyEditor':
        return pending(verifyEditor, b, 'Checking solution…');
      case 'resumeConfig':
        return pending(configureResume, null, 'Looking up skills…');
      case 'resumeSave':
        saveResumeOptions();
        break;
      case 'resumeOff':
        snapshot();
        delete state.resume;
        dialog.close();
        break;
      case 'grade':
        return pending(() => saveGrade(b.closest('.grading')), b, 'Saving…');
      case 'resumeResults':
        return pending(showReports, null, 'Loading reports…');
      case 'draft':
        show('chat');
        document.body.classList.add('draftView');
        input.blur();
        return;
      case 'resumeBuilder':
        conversation = null;
        input.focus();
        break;
      case 'asQuestion':
        return openEditor('voice', -1, conversation.idea || conversation.raw);
      case 'asRole': {
        const raw = conversation.raw;
        conversation = null;
        return pending(() => buildFromText(raw), null, 'Reading your brief…');
      }
      case 'lockItem':
      case 'unlockItem':
        snapshot();
        state.items[i].locked = a === 'lockItem';
        break;
      case 'redo':
        if (redo.length) {
          undo.push(state);
          state = redo.pop();
          conversation = null;
        }
        break;
      case 'retryProvider':
        return checkProvider();
      case 'aiInfo':
        if (model.startsWith('Groq'))
          return modal(
            esc(model),
            '<p>Chat and AI generation send prompts and relevant draft context to Groq. Keep sensitive information out of your draft. API limits depend on your Groq plan.</p>',
            btn('close', 'Close'),
          );
        if (model === 'Gemini 3.6 Flash')
          return modal(
            'Gemini 3.6 Flash',
            '<p>Chat and AI generation send your prompts and draft context to Google. Free-tier data may be used for product improvement. Keep personal and confidential information out of prompts.</p>',
            btn('close', 'Close'),
          );
        if (window.websiteCall && ['Manual', 'Offline', 'Connecting'].includes(model))
          return modal(
            'AI availability',
            '<p>Basic chat and interview setup use built-in rules. For AI-generated answers, ask your workspace administrator to check the AI provider.</p>',
            btn('close', 'Close'),
          );
        return modal(
          'Manual mode',
          '<p>AI generation is offline. Manual questions, built-in coding examples and the test runner work without a model.</p><p>For Groq, save STUDIO_GROQ_KEY in the engine .env using a Free Plan key. Refresh this page.</p>',
          btn('close', 'Got it', 'Check', 'primary'),
        );
      case 'home':
        return modal(
          'Create interview',
          '<p>Build an interview with AI or your own questions.</p>' +
            btn('start', 'Make interview via prompt', 'Sparkles', 'primary'),
        );
      case 'start':
        dialog.close();
        show('chat');
        return input.focus();
      case 'reset':
        return modal(
          'Start a new interview?',
          '<p>The current draft will be cleared. Your last approved version stays available.</p>',
          btn('close', 'Cancel') + btn('clear', 'Start over', 'RotateCcw', 'primary'),
        );
      case 'clear':
        rehearsals.clear();
        conversation = null;
        snapshot();
        state = blank();
        input.value = '';
        drafts = {};
        results = {};
        hints = {};
        responses = {};
        dialog.close();

        document.body.classList.remove('view');
        break;
      case 'close':
        dialog.close();
        return;
      case 'chooseManual':
      case 'chooseAI':
        return pending(
          () => chooseMode(a === 'chooseAI' ? 'ai' : 'manual', b.textContent),
          null,
          'Preparing your interview…',
        );
      case 'role':
        return submit(b.textContent);
      case 'count':
        return submit(String(i));
      case 'examples':
        return modal(
          'Prompt examples',
          '<p>Select a starting point, then edit it before sending.</p>' +
            examples.map((t, j) => btn('example', t, '', 'example', j)).join(''),
        );
      case 'example':
        dialog.close();
        return selectExample(examples[i]);
      case 'chat':
        return show(a);
      case 'undo':
        conversation = null;
        if (!undo.length) return toast('No previous changes in this session.');
        redo.push(state);
        state = undo.pop();
        $('#toast').hidden = true;
        break;
      case 'templates':
        return browseTemplates();
      case 'replaceTemplate':
        collect();
        return browseTemplates(editor);
      case 'manual':
        return openEditor('voice');
      case 'repo':
        return openEditor('repo');
      case 'coding':
        return chooseCoding();
      case 'manualCode':
        return openEditor('code');
      case 'leetcode':
        return pending(browseProblems, b, 'Loading…');
      case 'pickCode':
        return chooseProblem(
          problems.find((p) => Number(p.id) === i),
          null,
          'LeetCode',
        );
      case 'promptCode':
        return promptCode();
      case 'sampleCode':
        $('#requestCode').value = b.textContent;
        return $('#requestCode').focus();
      case 'makeCode':
        return pending(fromPrompt, b, 'Preparing…');
      case 'promptCases':
        return casePanel();
      case 'dismissCases':
        $('#casePrompt').replaceChildren();
        return;
      case 'lcCases':
      case 'examplesAI':
        return pending(() => testSource(a), b, 'Preparing…');
      case 'askMode':
        return pending(checkModeWithAI, b, 'Checking…');
      case 'makeChoices':
      case 'addOption':
      case 'removeOption':
        return pending(() => choiceAction(a, i), b, 'Preparing…');
      case 'edit':
        if (state.items[i].locked) return toast('Unlock this question before editing.');
        return openEditor(state.items[i].kind, i);
      case 'addCase':
      case 'dropCase':
      case 'saveItem':
        return await editorAction(a, i);
      case 'analyze':
        return pending(
          () => editorAction(a, i),
          b,
          a === 'analyze' ? 'Reading source…' : 'Generating…',
        );
      case 'generate':
        if (state.jd) return pending(() => jdQuestions(true), null, 'Preparing skill questions…');
        if (state.creationMode === 'ai' && !state.items.length)
          return pending(beginQuestions, null, 'Preparing questions…');
        if (model.startsWith('Groq') || model === 'Gemini 3.6 Flash')
          return submit(
            'Add ' +
              remaining() +
              ' questions for the current brief: ' +
              state.brief.slice(0, 1400),
          );
        return pending(() => generate(), null, 'Preparing questions…');
      case 'jdSkills':
        return pending(() => jdQuestions(false), null, 'Preparing skill questions…');
      case 'times':
        return reviewTimes(true);
      case 'saveTimes':
        saveTimes();
        break;
      case 'regenerate':
      case 'answer':
        return pending(() => suggestChange(i, a), b, 'Generating…');
      case 'useProposal':
        return useProposal();
      case 'versions':
        return showVersions();
      case 'restorePlan':
        restorePlan(i);
        break;
      case 'exportPlan':
        return download(JSON.stringify(versions()[i], null, 2));
      case 'settings':
        return settings();
      case 'apply': {
        const role = $('#role').value.trim(),
          count = Number($('#count').value),
          budget = Number($('#budget').value) || null;
        if (state.jd && (role !== state.role || $('#brief').value !== state.brief))
          throw Error('Attach a new JD to change its role or skills.');
        if (!role) throw Error('Please add a role.');
        validateNumbers(count, Math.max(1, state.items.length), 30, 'Question count');
        if (budget) validateNumbers(budget, count, count * 180, 'Time budget');
        snapshot();
        Object.assign(state, {
          role,
          ...(role !== state.role ? { resume: undefined } : {}),
          count,
          budget,
          brief: $('#brief').value,
          basic: $('#difficulty').value === 'Basic',
        });
        dialog.close();
        message('Updated the brief for ' + role + '.');
        break;
      }
      case 'more':
        if (state.count >= 30) throw Error('Maximum 30 questions.');
        snapshot();
        state.count++;
        break;
      case 'up':
        return moveQuestion(i, i - 1);
      case 'down':
        return moveQuestion(i, i + 1);
      case 'delete':
        snapshot();
        if (document.body.classList.contains('view')) show('chat');

        state.items.splice(i, 1);
        conversation = null;
        toast('Question removed. Use Undo to restore it.');
        break;
      case 'prev':
        index--;
        break;
      case 'next':
        index++;
        break;
      case 'see':
        state.last = state.items[i].id;
        save();
        index = i;
        return show('preview');
      case 'listen':
        return speak(b);
      case 'run':
        busy = true;
        try {
          await runTests(b);
        } finally {
          busy = false;
        }
        return;
      case 'hint': {
        const q = state.items[index];
        if (hints[q.id] >= 2) return toast('Both approach hints are shown. Try your own solution.');
        hints[q.id] = (hints[q.id] || 0) + 1;
        $('#hints').innerHTML = hintText(q);
        return;
      }
      case 'review':
        if (readyToFinish()) return review();
        return;
      case 'previous':
        return download(localStorage.getItem(approvedKey));
      case 'approve':
        return pending(
          async () => {
            if (!readyToFinish()) throw Error('Review the draft first.');
            const shuffle = $('#shuffle').checked;
            const timing = readPolicy();
            if (!Object.values(timing).every((x) => typeof x === 'string' || Number.isInteger(x)))
              throw Error('Use whole seconds for each timing field.');
            const adaptive = $('#adaptive').checked;
            const plan = await api('approve', {
              adaptive,
              hiring: state.hiring,
              companyScenario: state.companyScenario,
              qualityVotes: qualityVotes(),
              topicLimit: Number($('#topicLimit').value),
              timing,
              shuffle,
              role: state.role,
              count: state.count,
              budget: state.budget,
              items: state.items,
              jd: state.jd,
              resume: state.resume,
            });
            if (window.websiteCall) return;
            const { candidateRoom, reportKey, ...approved } = plan;
            localStorage.setItem(
              roomKey,
              JSON.stringify({ room: candidateRoom, key: reportKey, role: plan.role }),
            );
            const json = JSON.stringify(
              { ...approved, approvedAt: new Date().toISOString(), id: crypto.randomUUID() },
              null,
              2,
            );
            rememberApproval(JSON.parse(json));
            state.shuffle = shuffle;
            state.timing = timing;
            state.adaptive = adaptive;
            state.topicLimit = plan.topicLimit;
            localStorage.setItem(approvedKey, json);
            download(json);
            dialog.close();
            toast('Plan approved and saved on this device.');
          },
          b,
          'Checking plan…',
        );
    }
    render();
  } catch (error) {
    fail(error);
  }
};
render();
if (window.websiteCall) websiteOpen().catch((e) => toast(e.message));
async function checkProvider() {
  const banner = $('#providerNotice');
  const retry = banner.querySelector('button');
  if (retry.disabled) return;
  retry.disabled = true;
  retry.textContent = 'Checking…';
  try {
    model = (await api('status')).provider || 'Offline';
  } catch {
    model = 'Offline';
  } finally {
    banner.hidden = !window.websiteCall || !['Manual', 'Offline'].includes(model);
    $('#providerMessage').textContent =
      model === 'Manual'
        ? 'AI is not configured. Basic chat and template questions are available.'
        : 'Could not reach the interview service. Basic chat still works.';
    retry.disabled = false;
    retry.textContent = 'Check again';
    renderChat();
  }
}
if (!window.websiteCall || websiteMode !== 'reports') checkProvider();
