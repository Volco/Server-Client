'use strict';

// Run after `node build full` with DAWN_PATH pointing at the built server.
const assert = require('assert').strict;
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const dawn = process.env.DAWN_PATH || '/home/dawn/Dawn';
const {TeamValidator} = require(path.resolve(dawn, 'dist/sim/team-validator'));
const {Teams} = require(path.resolve(dawn, 'dist/sim/teams'));
const client = vm.createContext({
	Room: {extend: view => view}, Popup: {extend: view => view},
	Config: {routes: {client: 'example.org'}}, location: {}, document: {}, navigator: {userAgent: ''},
	localStorage: {getItem: () => null}, jQuery: Object.assign(() => ({css() {}, remove() {}}), {trim: s => s.trim()}),
});
client.window = client.exports = client;
client.$ = client.jQuery;
for (const name of ['data/pokedex', 'data/moves', 'data/items', 'data/abilities', 'data/typechart', 'data/aliases',
	'data/teambuilder-tables', 'data/search-index', 'js/battle-dex-data', 'js/battle-dex', 'js/battle-dex-search',
	'js/storage', 'js/client-teambuilder']) {
	const file = path.resolve(__dirname, '../play.pokemonshowdown.com', name + '.js');
	vm.runInContext(fs.readFileSync(file, 'utf8'), client, {filename: name});
}
const Search = vm.runInContext('DexSearch', client);
const {Storage} = client;
const oldTeam = 'Milotic-Mega||miloticite|marvelscale|recover||4,,,,,|||||';
assert.equal(Storage.unpackTeam(oldTeam, 'gen9worldscollideou')[0].species, 'Milotic-Mega');
for (const format of ['gen8untamedou', 'gen8untameddoublesou']) {
	const validator = TeamValidator.get(format);
	const dex = client.Dex.mod('gen8untamed');
	const room = Object.assign(Object.create(client.TeambuilderRoom), {curTeam: {format, gen: 8, dex}, curSet: {}, updateSetTop() {}});
	assert.equal(Storage.unpackTeam(oldTeam, format)[0].species, 'Milotic-Mega-U');
	assert.equal(Storage.importTeam('Milotic-Mega @ Miloticite\n- Recover', false, format)[0].species, 'Milotic-Mega-U');
	for (const species of ['Flygon-Mega-U', 'Milotic-Mega-U', 'Magcargo-Mega-U', 'Cacturne-Mega-U', 'Beakraft-F-Mega']) {
		room.setPokemon(species);
		const set = room.curSet;
		const mega = validator.dex.species.get(species);
		assert.equal(set.item, mega.requiredItems[0], species);
		for (const item of mega.requiredItems) assert.equal(dex.items.get(item).megaStone[mega.baseSpecies], species);
		const packed = Storage.packTeam([{...set, moves: ['Protect'], evs: {hp: 4}}]);
		assert.equal(validator.validateSet(Teams.unpack(packed)[0], {}), null, species);
	}
	room.setPokemon('Cacturne');
	assert.equal(room.curSet.ability, 'Water Absorb');
	assert.equal(new Search('ability', format, room.curSet).illegalLabel('sandveil'), 'Banned');
	const moves = new Search('move', format, room.curSet);
	moves.find('');
	assert.equal(moves.illegalLabel('doubleteam'), 'Banned');
	assert.equal(moves.illegalLabel('protect'), null);
}
