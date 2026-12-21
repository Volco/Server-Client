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
	Config: {hostURL: '/', routes: {client: 'example.org'}}, location: {}, document: {}, navigator: {userAgent: ''},
	localStorage: {getItem: () => null}, jQuery: Object.assign(() => ({css() {}, remove() {}}), {trim: s => s.trim()}),
});
client.window = client.exports = client;
client.$ = client.jQuery;
for (const name of ['data/pokedex', 'data/moves', 'data/items', 'data/abilities', 'data/typechart', 'data/aliases',
	'data/teambuilder-tables', 'data/search-index', 'js/battle-dex-data', 'js/battle-dex', 'js/battle-dex-search',
	'js/battle', 'js/storage', 'js/client-teambuilder']) {
	const file = path.resolve(__dirname, '../play.pokemonshowdown.com', name + '.js');
	vm.runInContext(fs.readFileSync(file, 'utf8'), client, {filename: name});
}
const Search = vm.runInContext('DexSearch', client);
const {Dex, Storage} = client;
const artwork = {
	'Flygon-Mega-U': 'flygon-mega-u', 'Milotic-Mega-U': 'milotic-mega-u', 'Magcargo-Mega-U': 'magcargo-mega',
	'Cacturne-Mega-U': 'cacturne-mega', 'Beakraft-F-Mega': 'beakraft-f',
};
assert.ok(Dex.getPokemonIcon('Eevee-Mega-U').includes('pokemonicons-sheet.png'));
assert.equal(Dex.getItemIcon('Flygonite U'), Dex.getItemIcon('Cacturnite-U'));
assert.notEqual(Dex.getItemIcon('Charizardite X'), Dex.getItemIcon('Cacturnite-U'));
const oldTeam = 'Milotic-Mega||miloticite|marvelscale|recover||4,,,,,|||||';
assert.equal(Storage.unpackTeam(oldTeam, 'gen9worldscollideou')[0].species, 'Milotic-Mega');
for (const format of ['gen8untamedou', 'gen8untameddoublesou']) {
	const validator = TeamValidator.get(format);
	const dex = Dex.mod('gen8untamed');
	const room = Object.assign(Object.create(client.TeambuilderRoom), {curTeam: {format, gen: 8, dex}, curSet: {}, updateSetTop() {}});
	assert.equal(Storage.unpackTeam(oldTeam, format)[0].species, 'Milotic-Mega-U');
	assert.equal(Storage.importTeam('Milotic-Mega @ Miloticite\n- Recover', false, format)[0].species, 'Milotic-Mega-U');
	for (const [species, sprite] of Object.entries(artwork)) {
		room.setPokemon(species);
		const set = room.curSet;
		assert.ok(Dex.getTeambuilderSprite(set, 8, format).includes(`/sprites/custom/${sprite}.png`), species);
		assert.ok(Dex.getPokemonIcon(species).includes(`/sprites/icons/${sprite}.png`), species);
		assert.equal(Dex.getSpriteData(species, true).url, `/sprites/customani/${sprite}.png`);
		assert.equal(Dex.getSpriteData(species, false).url, `/sprites/customani-back/${sprite}.png`);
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
