// Development server for docs/ with live reload. Zero dependencies.
// Serves on all interfaces so it's reachable from the local network.
//   npm run dev                 (port 5150)
//   npm run dev -- --port 5160
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs');
const portArg = process.argv.indexOf('--port');
const port = Number(portArg > -1 ? process.argv[portArg + 1] : process.env.PORT ?? 5150);
const host = '0.0.0.0';

const types = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.ico': 'image/x-icon'
};
const reloadSnippet = `<script>new EventSource('/__livereload').onmessage = () => location.reload();</script>`;
const clients = new Set();

const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/__livereload') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
        res.write(': connected\n\n');
        clients.add(res);
        req.on('close', () => clients.delete(res));
        return;
    }
    let file = path.join(root, decodeURIComponent(url.pathname));
    if (!file.startsWith(root)) {
        res.writeHead(403).end();
        return;
    }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
        file = path.join(file, 'index.html');
    }
    fs.readFile(file, (err, body) => {
        if (err) {
            res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
            return;
        }
        const ext = path.extname(file);
        if (ext === '.html') {
            body = body.toString().replace('</body>', `${reloadSnippet}</body>`);
        }
        res.writeHead(200, { 'content-type': types[ext] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
    });
});

// editors often write a file several times in a row, so wait for things to settle before reloading
let timer;
fs.watch(root, { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
        for (const client of clients) {
            client.write('data: reload\n\n');
        }
    }, 100);
});

server.listen(port, host, () => {
    console.log(`Serving docs/ with live reload on http://localhost:${port} (all interfaces)`);
});
