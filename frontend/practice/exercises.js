function execute(payload) {
  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.hidden = true;
    frame.sandbox = 'allow-scripts';
    const timer = setTimeout(() => finish({ error: 'Runner unavailable. Retry.' }), 12000);
    function finish(value) {
      clearTimeout(timer);
      window.removeEventListener('message', receive);
      frame.remove();
      if (value?.error || !value) reject(Error(String(value?.error || 'Invalid result')));
      else resolve(value);
    }
    function receive(event) {
      if (event.source === frame.contentWindow) finish(event.data);
    }
    window.addEventListener('message', receive);
    frame.onload = () => frame.contentWindow.postMessage(payload, '*');
    frame.src = './practice/' + (payload.sql ? 'sql' : 'javascript') + '.html';
    document.body.append(frame);
  });
}
function exercises(q) {
  const input = $('#answer'),
    output = $('#runOutput'),
    run = $('#runTask'),
    custom = $('#runCustom');
  let passed = false,
    revision = 0;
  highlight(input);
  input.oninput = () => {
    revision++;
    passed = false;
    output.replaceChildren();
  };
  async function check(own = false) {
    const current = revision;
    run.disabled = true;
    if (custom) custom.disabled = true;
    output.textContent = 'Running…';
    try {
      const code = input.value.trim();
      if (q.mode === 'sql') {
        if (!/^select\b/i.test(code) || code.replace(/;$/, '').includes(';'))
          throw Error('Write one SELECT statement.');
        const result = await execute({ sql: code, orders: q.tables.orders });
        if (current !== revision) return;
        showRun(result);
        passed =
          result.rows.length === 1 &&
          result.columns.length === 1 &&
          Number(result.rows[0][0]) === q.tables.orders.reduce((sum, v) => sum + v.amount, 0);
      } else {
        let inputs = q.cases.map((pair) => pair[0]);
        if (own) {
          try {
            inputs = [JSON.parse($('#customInput').value)];
          } catch {
            throw Error('Enter valid JSON in Custom input.');
          }
        }
        const { outputs } = await execute({ code, inputs });
        if (current !== revision) return;
        if (
          !Array.isArray(outputs) ||
          outputs.length !== inputs.length ||
          outputs.some((v) => typeof v !== 'string')
        )
          throw Error('Expected a result for each input.');
        if (own) {
          output.textContent = outputs[0];
          return;
        }
        const rows = q.cases.map(([x, expected], i) => [
          x,
          expected,
          outputs[i],
          String(expected) === outputs[i] ? 'Pass' : 'Retry',
        ]);
        const count = rows.filter((row) => row[3] === 'Pass').length;
        passed = count === rows.length;
        output.innerHTML =
          grid(['Input', 'Expected', 'Actual', 'Result'], rows) +
          count +
          ' / ' +
          rows.length +
          ' tests passed';
      }
    } catch (e) {
      if (current === revision) output.textContent = e.message;
    } finally {
      run.disabled = false;
      if (custom) custom.disabled = false;
    }
  }
  run.onclick = () => check();
  if (custom) custom.onclick = () => check(true);
  $('#resetEditor').onclick = () => {
    if (input.value !== (q.starter || '') && !confirm('Replace your work with the starting code?'))
      return;
    input.value = q.starter || '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.focus();
  };
  input.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      run.click();
    }
  });
  return () => passed;
}
