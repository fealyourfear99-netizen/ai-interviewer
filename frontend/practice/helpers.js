const $ = (s) => document.querySelector(s);
function esc(value) {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
}
let offline;
window.practicePython = {
  frame: './practice/kernel.html',
  async read(file) {
    if (parent.location.protocol === 'file:') {
      offline ??= new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = './practice/python-offline.js';
        script.onload = resolve;
        script.onerror = reject;
        document.head.append(script);
      });
      await offline;
      return Uint8Array.from(atob(window.pythonFiles[file]), (ch) => ch.charCodeAt(0)).buffer;
    }
    const response = await fetch('./studio-runtime/' + file, { credentials: 'omit' });
    if (!response.ok) throw Error('Python runtime unavailable');
    return response.arrayBuffer();
  },
};
