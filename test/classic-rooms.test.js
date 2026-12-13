'use strict';

const assert = require('assert').strict;
const fs = require('fs');
const vm = require('vm');

describe('Classic Rooms', () => {
	it('only skips settings confirmed by the current server and always requests fresh rooms', () => {
		const sent = [];
		const prefs = {language: 'english', blockPMs: false};
		const view = {extend: props => Object.assign(props, view)};
		const context = vm.createContext({
			Config: {server: {host: 'server.dawn-ps.com', port: 443}},
			location: {host: 'play.dawn-ps.com'}, document: {}, navigator: {userAgent: ''},
			Backbone: {Model: view, Router: view, View: view},
			jQuery: Object.assign(() => ({on() {}}), {trim: text => text.trim()}),
			_: require('../play.pokemonshowdown.com/js/lib/lodash.core.js'),
			BattleTextParser: {parseNameParts: name => ({name})}, toUserid: name => name.toLowerCase(),
			Dex: {prefs: () => prefs}, setInterval() {}, SockJS: function () {},
		});
		context.window = context;
		for (const file of ['client.js', 'client-rooms.js']) {
			const filename = require.resolve('../play.pokemonshowdown.com/js/' + file);
			vm.runInContext(fs.readFileSync(filename, 'utf8'), context, {filename});
		}
		const app = context.app = Object.assign(Object.create(context.App), {
			ignore: {}, on() {}, trigger() {}, send: data => sent.push(data),
			user: {on() {}, get: key => key === 'settings' ? prefs : '', set() {}, setPersistentName() {}},
		});
		function openRooms() {
			const room = Object.create(context.RoomsRoom);
			room.$el = {addClass() { return this; }, html() {}};
			room.initialize();
			return sent.splice(0);
		}

		app.connect();
		assert.deepEqual(openRooms(), ['/updatesettings ' + JSON.stringify(prefs), '/cmd rooms']);
		app.receive('|updateuser|Guest|0|1|{"blockPMs":false,"language":"english"}');
		assert.deepEqual(openRooms(), ['/cmd rooms']);
		prefs.blockPMs = true;
		assert.deepEqual(openRooms(), ['/updatesettings ' + JSON.stringify(prefs), '/cmd rooms']);
		prefs.blockPMs = false;
		assert.deepEqual(openRooms(), ['/updatesettings ' + JSON.stringify(prefs), '/cmd rooms']);
		app.receive('|updateuser|Guest|0|1|{"blockPMs":false}');
		assert.deepEqual(openRooms(), ['/updatesettings ' + JSON.stringify(prefs), '/cmd rooms']);
		app.receive('|updateuser|Guest|0|1|' + JSON.stringify(prefs));
		assert.deepEqual(openRooms(), ['/cmd rooms']);
		app.receive('|updateuser|Player|1|1');
		assert.deepEqual(openRooms(), ['/updatesettings ' + JSON.stringify(prefs), '/cmd rooms']);
		app.receive('|updateuser|Player|1|1|' + JSON.stringify(prefs));
		app.connect();
		assert.deepEqual(openRooms(), ['/updatesettings ' + JSON.stringify(prefs), '/cmd rooms']);
	});
});
