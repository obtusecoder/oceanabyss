// minimal static file server for the verification tools: node tools/serve.js [port]
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), port = +process.argv[2] || 8124;
const cache = path.join(require('os').tmpdir(), 'oceanabyss-cache');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.wgsl': 'text/plain', '.png': 'image/png' };
http.createServer((req, res) => {
  if (req.url.startsWith('/.cache/')) { // generated data of the verification runs, in the system's temp folder
    const f = path.join(cache, path.basename(req.url));
    if (req.method === 'PUT') { fs.mkdirSync(cache, { recursive: true }); return req.pipe(fs.createWriteStream(f)).on('finish', () => res.end()); }
    return fs.stat(f, (e, s) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-length': s.size }); fs.createReadStream(f).pipe(res); });
  }
  const f = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (e, d) => {
    if (e) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream', connection: 'close' });
    res.end(d);
  });
}).listen(port);
