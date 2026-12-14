'use strict';

const assert = require('assert').strict;
const fs = require('fs');
const vm = require('vm');
const template = fs.readFileSync(require.resolve('../play.pokemonshowdown.com/index.template.html'), 'utf8');
const client = new vm.Script(fs.readFileSync(require.resolve('../play.pokemonshowdown.com/js/client.js'), 'utf8'));

function start(search = '', framed = false) {
	const sockets = [], events = [];
	class SockJS {
		constructor(url) {
			this.url = url;
			this.readyState = 0;
			sockets.push(this);
		}
		open() { this.readyState = SockJS.OPEN; if (this.onopen) this.onopen(); }
		close() { this.readyState = SockJS.CLOSED; if (this.onclose) this.onclose(); }
		send(data) { events.push(data); }
	}
	SockJS.OPEN = 1;
	SockJS.CLOSED = 3;
	const view = {extend: props => Object.assign(props, view)};
	const context = vm.createContext({
		location: {origin: 'https://play.dawn-ps.com', host: 'play.dawn-ps.com', search},
		document: {}, navigator: {userAgent: ''}, setTimeout() {},
		Backbone: {Model: view, Router: view, View: view},
		jQuery: Object.assign(() => ({on() {}}), {trim: text => text.trim()}),
		Dex: {prefs: key => key === 'avatar' ? '42' : null},
	});
	context.window = context.self = context;
	context.top = framed ? {} : context;
	const head = template.split('<link rel="stylesheet"')[0];
	for (const [, attrs, code] of head.matchAll(/<script([^>]*)>([^]*?)<\/script>/g)) {
		if (attrs.includes('sockjs-')) context.SockJS = SockJS;
		if (!attrs) vm.runInContext(code, context);
	}
	context.SockJS = SockJS;
	client.runInContext(context);
	const app = context.app = Object.assign(Object.create(context.App), {
		trigger: event => events.push(event), receive: data => events.push(data),
		addPopupMessage: () => events.push('blocked'),
	});
	return {app, sockets, events, config: context.Config};
}

describe('Classic Dawn startup', () => {
	it('keeps the early challenge and sends saved preferences before processing messages', () => {
		const {app, sockets, events} = start();
		assert.equal(sockets.length, 1);
		const socket = sockets[0];
		assert.equal(socket.url, 'https://server.dawn-ps.com:443/showdown');
		socket.open();
		socket.onmessage({data: '|challstr|4|abc'});
		socket.onmessage({data: '|formats|test'});
		app.send('/autojoin lobby');
		assert.deepEqual(events, []);
		app.connect();
		socket.onmessage({data: '|init|chat'});
		assert.equal(sockets.length, 1);
		assert.deepEqual(events, [
			'init:socketopened', '|/avatar 42,1', '|/autojoin lobby', '|challstr|4|abc', '|formats|test', '|init|chat',
		]);
	});
	it('uses the normal fallback if the pending connection fails', () => {
		const {app, sockets, events} = start();
		assert.equal(sockets.length, 1);
		app.connect();
		sockets[0].close();
		assert.equal(sockets.length, 2);
		assert.equal(sockets[1].url, 'https://server.dawn-ps.com:443');
		sockets[1].open();
		assert.deepEqual(events, ['init:socketopened', '|/avatar 42,1']);
	});
	it('never uses a stale login challenge from a closed socket', () => {
		const {app, sockets, events} = start();
		assert.equal(sockets.length, 1);
		sockets[0].open();
		sockets[0].onmessage({data: '|challstr|4|old'});
		sockets[0].close();
		app.connect();
		assert.equal(sockets.length, 2);
		sockets[1].open();
		assert.deepEqual(events, ['init:socketopened', '|/avatar 42,1']);
	});
	it('skips frames and server overrides, and discards a blocked connection', () => {
		assert.equal(start('', true).sockets.length, 0);
		const other = start('?~~other.example:443');
		assert.equal(other.sockets.length, 0);
		other.app.connect();
		assert.equal(other.sockets[0].url, 'https://other.example:443/showdown');
		const {app, config, sockets, events} = start();
		config.bannedHosts = ['server.dawn-ps.com'];
		app.connect();
		assert.equal(sockets[0].readyState, 3);
		assert.deepEqual(events, ['blocked']);
	});
});
