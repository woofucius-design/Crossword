// Serves a web build for the browser checks: node scripts/checks/serve.js /tmp/web 8099
const http = require('http'), fs = require('fs'), path = require('path');
const [root, port] = [process.argv[2] || '/tmp/web', +(process.argv[3] || 8099)];
const type = { '.js': 'text/javascript', '.html': 'text/html', '.ttf': 'font/ttf', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' };
http.createServer((q, r) => {
  const f = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  const at = f.startsWith(path.resolve(root)) && fs.existsSync(f) && fs.statSync(f).isFile() ? f : path.join(root, 'index.html');
  r.writeHead(200, { 'content-type': type[path.extname(at)] || 'application/octet-stream' });
  fs.createReadStream(at).pipe(r);
}).listen(port);
