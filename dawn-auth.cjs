'use strict';

// Run separately from the web root, behind the play.dawn-ps.com HTTPS proxy.
const http = require('node:http');
const {randomBytes, createHash} = require('node:crypto');
const {DatabaseSync} = require('node:sqlite');
const lifetime = 14 * 86400;
const cookie = '__Host-dawn';
const attributes = 'Path=/; Secure; HttpOnly; SameSite=Strict';
const hash = value => createHash('sha256').update(value).digest('hex');

function createProxy(file, upstream = fetch, now = Date.now) {
	const db = new DatabaseSync(file);
	db.exec('CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, sid TEXT NOT NULL, expires INTEGER NOT NULL)');
	const lookup = db.prepare('SELECT sid FROM sessions WHERE id = ? AND expires > ?');
	const revoke = db.prepare('DELETE FROM sessions WHERE id = ?');
	const purge = db.prepare('DELETE FROM sessions WHERE expires <= ?');
	const cleanup = setInterval(() => purge.run(now()), 3600000).unref();
	const server = http.createServer(async (req, res) => {
		res.setHeader('Cache-Control', 'no-store');
		res.setHeader('Content-Type', 'text/plain; charset=utf-8');
		res.setHeader('X-Content-Type-Options', 'nosniff');
		if (req.url !== '/dawn-auth' || req.method !== 'POST' || req.headers.origin !== 'https://play.dawn-ps.com') {
			return res.writeHead(403).end();
		}
		try {
			let raw = '';
			for await (const chunk of req.setEncoding('utf8')) {
				raw += chunk;
				if (raw.length > 8192) return res.writeHead(413).end();
			}
			const input = new URLSearchParams(raw);
			const act = input.get('act');
			if (!['login', 'getassertion', 'upkeep', 'logout'].includes(act)) return res.writeHead(400).end();
			const body = new URLSearchParams({act});
			const fields = act === 'login' ? ['name', 'pass', 'challstr'] : ['userid', 'challstr'];
			for (const field of fields) if (input.has(field)) body.set(field, input.get(field));
			const token = /(?:^|;\s*)__Host-dawn=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '');
			const id = token && hash(token[1]);
			const session = id && lookup.get(id, now());
			const headers = {};
			if (session && act !== 'login') headers.cookie = `sid=${session.sid}`;
			if (act === 'logout') {
				if (id) revoke.run(id);
				res.setHeader('Set-Cookie', `${cookie}=; ${attributes}; Max-Age=0`);
				if (!session) return res.end(']{"actionsuccess":true}');
			}
			const response = await upstream('https://play.pokemonshowdown.com/~~dawn/action.php', {
				method: 'POST', body, headers, redirect: 'error', signal: AbortSignal.timeout(8000),
			});
			if (!response.ok) return res.writeHead(502).end();
			const text = await response.text();
			if (act !== 'getassertion') {
				const data = JSON.parse(text.replace(/^\]/, ''));
				if (act === 'login' && data.curuser?.loggedin) {
					const sid = response.headers.getSetCookie().find(value => /^sid=[^;]+;/.test(value));
					if (!sid || /max-age=0\b/i.test(sid)) return res.writeHead(502).end();
					const key = randomBytes(32).toString('hex');
					if (id) revoke.run(id);
					db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(hash(key), sid.slice(4).split(';')[0], now() + lifetime * 1000);
					res.setHeader('Set-Cookie', `${cookie}=${key}; ${attributes}; Max-Age=${lifetime}`);
				} else if (act === 'upkeep' && session && data.loggedin === false) {
					revoke.run(id);
				}
			}
			res.end(text);
		} catch {
			res.writeHead(502).end();
		}
	});
	server.on('close', () => {
		clearInterval(cleanup);
		db.close();
	});
	return server;
}

module.exports = {createProxy};
if (require.main === module) {
	process.umask(0o077);
	createProxy('/var/lib/dawn-auth/sessions.db').listen(8787, '127.0.0.1');
}
