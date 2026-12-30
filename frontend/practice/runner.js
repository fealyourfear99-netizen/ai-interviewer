// This file is embedded only in a sandboxed frame with no origin or network.
function runJavaScript() {
  self.onmessage = ({ data: inputs }) => {
    const send = self.postMessage.bind(self);
    try {
      const outputs = inputs.map((x) => JSON.stringify(solve(x))?.slice(0, 2000) ?? 'undefined');
      send({ outputs });
    } catch (e) {
      send({ error: String(e).slice(0, 300) });
    }
  };
}
function runSQL() {
  self.onmessage = async ({ data: { sql, orders } }) => {
    try {
      const SQL = await initSqlJs();
      const db = new SQL.Database();
      db.run('CREATE TABLE orders(id INTEGER PRIMARY KEY, amount INTEGER)');
      for (const { id, amount } of orders) db.run('INSERT INTO orders VALUES (?,?)', [id, amount]);
      db.run('PRAGMA query_only = ON');
      const st = db.prepare(sql),
        columns = st.getColumnNames(),
        rows = [];
      while (rows.length < 51 && st.step())
        rows.push(st.get().map((v) => (v == null ? null : String(v).slice(0, 300))));
      st.free();
      db.close();
      postMessage({ columns, rows: rows.slice(0, 50), truncated: rows.length > 50 });
    } catch (e) {
      postMessage({ error: String(e).slice(0, 300) });
    }
  };
}
window.onmessage = ({ source, data }) => {
  if (source !== parent || parent === window) return;
  window.onmessage = null;
  const sql = data.sql !== undefined;
  const src = sql
    ? sqlSource + '\n(' + runSQL.toString() + ')()'
    : data.code + '\n;(' + runJavaScript.toString() + ')()';
  const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
  const worker = new Worker(url);
  let timer;
  function finish(value) {
    clearTimeout(timer);
    worker.terminate();
    URL.revokeObjectURL(url);
    parent.postMessage(value, '*');
  }
  worker.onmessage = (e) => finish(e.data);
  worker.onerror = (e) => {
    e.preventDefault();
    finish({ error: e.message || 'Check the code syntax.' });
  };
  worker.postMessage(sql ? data : data.inputs);
  timer = setTimeout(
    () => finish({ error: 'Time limit reached. Check the loop and retry.' }),
    sql ? 4000 : 1800,
  );
};
