'use strict';

const assert = require('assert').strict;
const fs = require('fs');
const vm = require('vm');
const script = new vm.Script(fs.readFileSync(require.resolve('../play.pokemonshowdown.com/js/client.js'), 'utf8'));

function classicClient() {
	const view = {extend: props => Object.assign(props, view)};
	const requests = [], sent = [], notices = [];
	const context = vm.createContext({
		Config: {server: {id: 'dawn', host: 'server.dawn-ps.com', port: 443}},
		location: {origin: 'https://play.dawn-ps.com'}, document: {}, navigator: {userAgent: ''},
		Backbone: {Model: view, Router: view, View: view},
		jQuery: Object.assign(() => ({on() {}}), {ajax(options) {
			requests.push(options);
			return {fail() {}};
		}}),
		app: {trigger() {}, send: data => sent.push(data), addPopupMessage: message => notices.push(message)},
		Storage: {safeJSON: callback => callback}, toUserid: name => name.toLowerCase(),
		crypto: require('crypto').webcrypto, btoa, TextEncoder, Uint8Array,
	});
	context.window = context;
	script.runInContext(context);
	const user = Object.assign(Object.create(context.User), {challstr: '4|abc', set() {}});
	return {user, requests, sent, notices};
}

describe('Classic login', () => {
	for (const remember of [false, true]) {
		it(`sends the password directly to Showdown with remember=${remember}`, () => {
			const {user, requests} = classicClient();
			user.passwordRename('Example', 'dummy', null, remember);
			assert.equal(requests.length, 1);
			assert.equal(requests[0].url, 'https://play.pokemonshowdown.com/~~dawn/action.php');
			assert.equal(requests[0].data.sid, 'hi');
			assert.equal(requests[0].data.challstr, '4|abc');
		});
	}
	it('still completes the verified login when IndexedDB is blocked', async () => {
		const {user, requests, sent, notices} = classicClient();
		user.passwordRename('Example', 'dummy', null, true);
		await requests[0].success({curuser: {loggedin: true}, assertion: 'example-assertion'});
		assert.deepEqual(sent, ['/trn Example,0,example-assertion']);
		assert.equal(notices.length, 1);
		assert.match(notices[0], /could not save/);
	});
	it('discards login responses for a disconnected socket', async () => {
		const {user, requests, sent} = classicClient();
		user.passwordRename('Example', 'dummy', null, true);
		user.challstr = '4|other';
		await requests[0].success({curuser: {loggedin: true}, assertion: 'example-assertion'});
		assert.equal(sent.length, 0);
	});
});
