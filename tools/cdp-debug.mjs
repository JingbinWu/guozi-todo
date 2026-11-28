// 调试真实 Tauri 窗口：连接 WebView2 的 CDP 端口
// 用法: node tools/cdp-debug.mjs <port> [evaluate 表达式]
// 前置：启动应用时设置 WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9223
const port = process.argv[2] ?? '9223';
const expression = process.argv[3] ?? 'document.activeElement && document.activeElement.outerHTML';

const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
console.log('targets:');
for (const t of targets) console.log(' -', t.type, t.url, t.webSocketDebuggerUrl ? '' : '(no ws)');

for (const target of targets.filter((t) => t.type === 'page' || t.type === 'webview')) {
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let seq = 0;
  const pending = new Map();
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      const id = ++seq;
      pending.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });

  await send('Runtime.enable');
  const result = await send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  console.log(`\n== ${target.url} ==`);
  if (result.result?.exceptionDetails) {
    console.log('ERROR:', result.result.exceptionDetails.exception?.description);
  } else {
    console.log(JSON.stringify(result.result?.result?.value, null, 2));
  }
  ws.close();
}
process.exit(0);
