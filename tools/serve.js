// node tools/serve.js [port] [folder]: the built game, or another folder, on http://localhost:8080. Only this computer can reach it.
const http = require('http'), fs = require('fs'), path = require('path');
const port = +process.argv[2] || 8080, dist = path.resolve(process.argv[3] || path.join(__dirname, '../rocket-builder/dist'));
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
if (!fs.existsSync(path.join(dist, 'index.html'))) { console.error('Build it first: npm run build'); process.exit(1); }
http.createServer((q, r) => {
  let file; try { file = path.join(dist, decodeURIComponent(q.url.split('?')[0])); if (file.endsWith(path.sep) || file === dist) file = path.join(file, 'index.html'); } catch { file = ''; }
  const type = types[path.extname(file)]; // nothing outside the folder, and nothing of another kind
  if (!type || !file.startsWith(dist + path.sep) || !fs.existsSync(file)) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', type); r.setHeader('cache-control', 'no-store'); r.end(fs.readFileSync(file));
}).on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is taken. Try: node tools/serve.js ${port + 1}${process.argv[3] ? ' ' + process.argv[3] : ''}` : e.message); process.exit(1); })
  .listen(port, 'localhost', () => console.log(`Road to Pim is on http://localhost:${port}  (Ctrl+C stops it)`));
