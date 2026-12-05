
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const host = '127.0.0.1';
const port = 4173;
const baseUrl = `http://${host}:${port}`;
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.webp': 'image/webp',
  '.woff': 'font/woff'
};

const publicFiles = new Set([
  'index.html',
  'style.css',
  'app.js',
  'store.js',
  'seed.js',
  'assets/fonts/noto-sans-regular.woff',
  'assets/fonts/noto-sans-bold.woff',
  'assets/fonts/noto-sans-italic.woff'
]);

for (let n = 1; n <= 8; n++) {
  publicFiles.add(`assets/b${n}.webp`);
}

const server = http.createServer((request, response) => {
  const url = new URL(request.url, baseUrl);
  const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);

  if (!publicFiles.has(name)) {
    response.writeHead(404).end();
    return;
  }

  fs.readFile(path.join(__dirname, name), (error, body) => {
    if (error) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {
      'Content-Type': contentTypes[path.extname(name)],
      'Cache-Control': 'no-cache'
    });
    response.end(body);
  });
});

server.on('error', error => {
  const message = error.code === 'EADDRINUSE'
    ? `Cổng ${port} đang được dùng. Nếu đã chạy Alpha Books, hãy mở ${baseUrl}.`
    : error.message;
  console.error(message);
  process.exitCode = 1;
});

server.listen(port, host, () => {
  console.log(`Alpha Books: ${baseUrl}  (Ctrl+C để dừng)`);
});
