'use strict';
// Optional fallback for Windows with Node.js, no external packages or build step.
const http = require('http');
const fs = require('fs');
const path = require('path');
const {spawn} = require('child_process');
const root = path.resolve(__dirname, '../web');
const host = '127.0.0.1';
const preferred = 43721;
const open = !process.argv.includes('--no-open');
const types = {
  '.js':'text/javascript; charset=utf-8', '.mjs':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.html':'text/html; charset=utf-8',
  '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg',
  '.gif':'image/gif', '.ico':'image/x-icon', '.webp':'image/webp',
  '.wasm':'application/wasm', '.task':'application/octet-stream',
  '.woff':'font/woff', '.woff2':'font/woff2', '.ttf':'font/ttf',
  '.txt':'text/plain; charset=utf-8', '.json':'application/json'
};
let port, idle = 0;
const server = http.createServer((req, res) => {
  res.setHeader('X-Astra', 'local');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
  const status = code => { res.writeHead(code); res.end(); };
  if (!['GET','HEAD'].includes(req.method)) return status(405);
  if (![host+':'+port,'localhost:'+port].includes(req.headers.host)
      || (req.headers.origin && req.headers.origin !== 'http://'+req.headers.host)) return status(403);
  let url;
  try { url = decodeURIComponent(req.url.split('?')[0]); }
  catch { return status(400); }
  if (url === '/_ping') { idle = 0; return status(204); }
  if (url === '/') url = '/index.html';
  if (!url.startsWith('/')) return status(404);
  let file = root, info;
  try {
    for (const name of url.slice(1).split('/')) {
      if (!name || name[0] === '.' || /[\\:*?"<>|\x00-\x1f]|[. ]$/.test(name)) return status(404);
      file = path.join(file, name);
      info = fs.lstatSync(file);
      if (info.isSymbolicLink()) return status(404);
    }
    if (!info.isFile()) return status(404);
  } catch { return status(404); }
  idle = 0;
  const etag = '"' + info.size + '-' + info.mtimeMs + '"';
  res.setHeader('ETag', etag);
  res.setHeader('Cache-Control', 'private, no-cache');
  if (req.headers['if-none-match'] === etag) return status(304);
  res.writeHead(200, {
    'Content-Type': types[path.extname(file).toLowerCase()] || 'application/octet-stream',
    'Content-Length': info.size
  });
  if (req.method === 'HEAD') return res.end();
  const stream = fs.createReadStream(file);
  stream.on('error', () => res.destroy());
  res.on('close', () => stream.destroy());
  stream.pipe(res);
});
server.timeout = 15000;
server.keepAliveTimeout = 2000;

function browser(p) {
  const url = 'http://' + host + ':' + p + '/';
  console.log('Astra  ' + url);
  if (!open) return;
  const choices = [];
  for (const app of ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe']) {
    for (const root of [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA]) {
      if (root && fs.existsSync(path.join(root, app))) choices.push(path.join(root, app));
    }
  }
  const start = () => {
    if (!choices.length) return console.log('请将上方地址粘贴到浏览器。');
    const child = spawn(choices.shift(), ['--new-window',url], {detached:true, stdio:'ignore'});
    child.on('error', start);
    child.unref();
  };
  start();
}

// Reuse the active native launcher or a running fallback when the preferred port is busy.
async function alreadyRunning(p) {
  return new Promise(resolve => {
    const req = http.get({host,port:p,path:'/_ping',agent:false}, res => {
      resolve(res.statusCode === 204 && res.headers['x-astra'] === 'local');
      res.destroy();
    });
    req.on('error', () => resolve(false));
    const alarm = setTimeout(() => req.destroy(), 650);
    req.on('close', () => clearTimeout(alarm));
  });
}
async function start() {
  if (!fs.existsSync(path.join(root, 'index.html'))) throw Error('缺少 web/index.html，请保留项目完整目录。');
  for (let i = 0; ; ++i) {
    const p = i < 12 ? preferred + i : 0;
    try {
      await new Promise((resolve, reject) => {
        const onError = err => { server.off('listening', onReady); reject(err); };
        const onReady = () => { server.off('error', onError); resolve(); };
        server.once('error', onError);
        server.once('listening', onReady);
        server.listen(p, host);
      });
      port = server.address().port;
      browser(port);
      console.log('使用过程中请保留本窗口。关闭网页约 3 分钟后自动退出。');
      setInterval(() => { if (++idle >= 180) process.exit(0); }, 1000).unref();
      return;
    } catch (e) {
      if (p && (e.code === 'EADDRINUSE' || e.code === 'EACCES')) {
        if (await alreadyRunning(p)) { browser(p); return; }
      } else throw e;
    }
  }
}
start().catch(e => { console.error(e.message); process.exitCode = 1; });