'use strict';

const assert = require('assert').strict;
const {createProxy} = require('../dawn-auth.cjs');

describe('Classic Dawn sessions', () => {
	let server, url, now, seen;
	before(async () => {
		now = Date.now();
		server = createProxy(':memory:', async (target, {headers, body}) => {
			seen = {target, headers, body};
			const login = body.get('act') === 'login';
			return new Response(login ? ']{"curuser":{"loggedin":true}}' : ']{}', {
				headers: login ? {'Set-Cookie': 'sid=Example%2C42%2Ctest; Domain=pokemonshowdown.com; Secure'} : {},
			});
		}, () => now);
		await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
		url = `http://127.0.0.1:${server.address().port}/dawn-auth`;
	});
	after(() => server.close());
	function post(body, cookie = '', origin = 'https://play.dawn-ps.com') {
		return fetch(url, {method: 'POST', headers: {origin, cookie}, body: new URLSearchParams(body)});
	}
	async function login() {
		const response = await post({act: 'login', name: 'Example', pass: 'dummy', challstr: '4|abc'});
		const cookie = response.headers.get('set-cookie');
		assert.match(cookie, /^__Host-dawn=[a-f0-9]{64}; Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=1209600$/);
		return cookie.split(';')[0];
	}
	it('restores with a fresh challenge and enforces absolute expiry', async () => {
		const cookie = await login();
		now += 1209600000 - 1;
		const refreshed = await post({act: 'upkeep', challstr: '4|new', sid: 'ignored'}, cookie);
		assert.equal(seen.headers.cookie, 'sid=Example%2C42%2Ctest');
		assert.equal(seen.body.get('challstr'), '4|new');
		assert(!seen.body.has('sid'));
		assert(!refreshed.headers.has('set-cookie'));
		now++;
		await post({act: 'upkeep'}, cookie);
		assert(!seen.headers.cookie);
	});
	it('revokes the browser session even if the old cookie is replayed', async () => {
		const cookie = await login();
		const response = await post({act: 'logout', userid: 'example'}, cookie);
		assert.match(response.headers.get('set-cookie'), /Max-Age=0/);
		await post({act: 'upkeep'}, cookie);
		assert(!seen.headers.cookie);
	});
	it('rejects foreign origins and unsupported actions', async () => {
		assert.equal((await post({act: 'login'}, '', 'https://example.org')).status, 403);
		assert.equal((await post({act: 'other'})).status, 400);
	});
});
