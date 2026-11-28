// 打开某个页面并收集控制台异常，用于排查“白屏”
// 用法: node tools/cdp-console.mjs <port> <url 片段> [reload]
const port = process.argv[2] ?? '9223';
const match = process.argv[3] ?? 'desktop.html';
const reload = process.argv[4] !== 'no-reload';

const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const target = targets.find((t) => t.url.includes(match));
if (!target) {
  console.log('target not found');
  process.exit(1);
}

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let seq = 0;
const pending = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
    return;
  }
  if (m.method === 'Runtime.exceptionThrown') {
    const d = m.params.exceptionDetails;
    console.log('EXCEPTION:', d.exception?.description ?? d.text);
  }
  if (m.method === 'Runtime.consoleAPICalled') {
    console.log('CONSOLE', m.params.type + ':', m.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
  }
  if (m.method === 'Log.entryAdded') {
    console.log('LOG', m.params.entry.level + ':', m.params.entry.text);
  }
};
const send = (method, params = {}) =>
  new Promise((res) => {
    const id = ++seq;
    pending.set(id, res);
    ws.send(JSON.stringify({ id, method, params }));
  });

await send('Runtime.enable');
await send('Log.enable');
await send('Page.enable');
if (reload) await send('Page.reload', { ignoreCache: true });
await new Promise((r) => setTimeout(r, 3500));

const html = await send('Runtime.evaluate', {
  expression: "document.getElementById('root')?.innerHTML?.slice(0,120) ?? 'no root'",
  returnByValue: true,
});
console.log('root html:', html.result?.result?.value);
process.exit(0);
