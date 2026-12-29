import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { create, code, move } from './engine.mjs';
const page = readFileSync(new URL('./play.html', import.meta.url));
const rooms = new Map();
const lifetime = 7200000;
setInterval(() => {
    for (const [id, r] of rooms)
        if (r.expires < Date.now())
            rooms.delete(id);
}, 60000).unref();
export const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'GET' && req.url === '/') {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.end(page);
    }
    if (req.method !== 'POST' || req.url !== '/api/game')
        return res.writeHead(404).end();
    res.setHeader('Content-Type', 'application/json');
    try {
        if (!req.headers['content-type']?.startsWith('application/json'))
            throw Error('JSON required');
        let body = '';
        req.setEncoding('utf8');
        for await (const chunk of req) {
            body += chunk;
            if (body.length > 1024)
                throw Error('Request too large');
        }
        const q = JSON.parse(body);
        let room = q.room;
        const fresh = q.action === 'create';
        if (fresh) {
            if (rooms.size >= 500)
                throw Error('Room limit reached');
            do {
                room = code();
            } while (rooms.has(room));
            q.action = 'join';
        }
        const record = fresh ? { game: create(q.cup), expires: Date.now() + lifetime } : rooms.get(room);
        if (!record || record.expires < Date.now())
            throw Error('Room missing or expired');
        // Each move runs synchronously. No other request can interleave with scoring.
        const view = move(record.game, q);
        if (q.action !== 'poll')
            record.expires = Date.now() + lifetime;
        rooms.set(room, record);
        res.end(JSON.stringify({ ...view, room }));
    }
    catch (e) {
        res.writeHead(400).end(JSON.stringify({ error: e.message }));
    }
});
if (import.meta.main || process.argv[1] === fileURLToPath(import.meta.url))
    server.listen(Number(process.env.PORT || 3000), '0.0.0.0', () => console.log('Breakbeat on port', server.address().port));
