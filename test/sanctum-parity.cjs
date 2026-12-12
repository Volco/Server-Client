'use strict';

// Run after building Dawn and `node build full`, with DAWN_PATH set to that server checkout.
const assert = require('assert').strict;
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const dawn = process.env.DAWN_PATH || '/home/dawn/Dawn';
const {Dex} = require(path.resolve(dawn, 'dist/sim/dex'));
const {TeamValidator} = require(path.resolve(dawn, 'dist/sim/team-validator'));
const root = path.resolve(__dirname, '../play.pokemonshowdown.com');
const client = vm.createContext({});
client.window = client.exports = client;
for (const name of ['data/pokedex', 'data/moves', 'data/items', 'data/abilities', 'data/typechart', 'data/aliases',
	'data/teambuilder-tables', 'data/search-index', 'js/battle-dex-data', 'js/battle-dex', 'js/battle-dex-search']) {
	vm.runInContext(fs.readFileSync(path.join(root, name + '.js'), 'utf8'), client, {filename: name});
}
const Search = vm.runInContext('DexSearch', client);
const set = (species, ability, move, item = '') => ({species, ability, moves: [move], item, nature: 'Serious', evs: {hp: 4}});
const formats = Dex.formats.all().filter(f => f.mod === 'gen9sanctified');
let itemChecks = 0;
let stoneChecks = 0;
for (const format of formats) {
	const validator = TeamValidator.get(format.id);
	const search = new Search('item', format.id, 'rattata');
	search.find('');
	assert.equal(search.dex.modid, format.mod, format.name);
	assert.equal(validator.validateSet(set('Rattata', 'Guts', 'Protect'), {}), null, format.name);
	const listed = new Set(search.results.filter(row => row[0] === 'item').map(row => row[1]));
	for (const item of validator.dex.items.all()) {
		const accepted = !validator.validateSet(set('Rattata', 'Guts', 'Protect', item.name), {});
		assert.equal(listed.has(item.id), accepted, `${format.name}: ${item.name} membership`);
		assert.equal(!search.illegalLabel(item.id), accepted, `${format.name}: ${item.name} badge`);
		itemChecks++;
		for (const holder of Object.keys(item.megaStone || {})) {
			const species = validator.dex.species.get(holder);
			// Isolate the stone, not an unrelated species, move or ability ban on the set.
			const ability = Object.values(species.abilities).find(a => !validator.validateSet(set(holder, a, 'Protect'), {}));
			if (!ability) continue;
			const holderSearch = new Search('item', format.id, holder);
			holderSearch.find(item.name);
			const acceptedOnHolder = !validator.validateSet(set(holder, ability, 'Protect', item.name), {});
			assert.equal(!holderSearch.illegalLabel(item.id), acceptedOnHolder, `${format.name}: ${holder} @ ${item.name}`);
			stoneChecks++;
		}
	}
}

for (const [format, species, ability, move, item, expected] of [
	['gen9thecontainmentzone', 'Rinseon', 'Sterilize', 'Wipe', '', true],
	['gen9sanctifiedou', 'Smeargle', 'Own Tempo', 'Wipe', '', true],
	['gen9sanctifiedou', 'Mew', 'Synchronize', 'Hidden Power Ice', '', true],
	['gen9sanctifiedou', 'Mew', 'Synchronize', 'Rock Climb', '', false],
	['gen9sanctifiedou', 'Tatsugiri-Droopy-Mega', 'Storm Drain', 'Surf', 'Tatsugirinite', true],
	['gen9sanctifiedou', 'Floette-Eternal', 'Flower Veil', 'Light of Ruin', '', true],
	['gen9sanctifiedag', 'Floette-Eternal', 'Flower Veil', 'Light of Ruin', '', false],
	['gen9sanctifiedbh', 'Mew', 'Sturdy', 'All to Stone', '', false],
	['gen9sanctifiedbh', 'Mew', 'Sturdy', 'Pursuit', '', true],
]) {
	const teamSet = set(species, ability, move, item);
	const problems = TeamValidator.get(format).validateSet(structuredClone(teamSet), {});
	const label = `${format}: ${species} / ${move}`;
	assert.equal(!problems, expected, `${label}: ${problems}`);
	const search = new Search('move', format, teamSet);
	search.find(move);
	assert.equal(!search.illegalLabel(Dex.toID(move)), expected, label);
}

const mod = Dex.mod('gen9sanctified');
const dex = client.Dex.mod('gen9sanctified');
const zone = TeamValidator.get('gen9thecontainmentzone');
const picker = new Search('pokemon', zone.format.id);
for (const name of ['Gastrodon-East', 'Sawsbuck-Winter', 'Alcremie-Salted-Cream']) {
	const form = mod.species.get(name);
	const base = mod.species.get(form.baseSpecies);
	const ability = form.abilities[0];
	assert.equal(zone.validateSet(set(name, ability, 'Protect'), {}), null, name);
	assert.ok(zone.validateSet(set(base.name, ability, 'Protect'), {}), base.name);
	picker.find(name);
	assert.equal(picker.results.find(row => row[0] === 'pokemon')?.[1], form.id, name);
	assert.equal(picker.illegalLabel(form.id), null);
	assert.equal(picker.illegalLabel(base.id), 'Illegal');
	for (const query of ['', ability]) {
		picker.find(query);
		assert.ok(picker.results.some(row => row[1] === form.id), `${name}: ${query || 'browse'}`);
		assert.ok(!picker.results.some(row => row[1] === base.id), base.name);
	}
}

const ou = new Search('pokemon', 'gen9sanctifiedou');
ou.find('Gastrodon');
assert.ok(ou.results.some(row => row[1] === 'gastrodon'));
assert.ok(!ou.results.some(row => row[1] === 'gastrodoneast'));
ou.find('Tatsugiri-Mega');
assert.equal(ou.results.find(row => row[0] === 'pokemon')[1], 'tatsugiricurlymega');

for (const [kind, ids] of Object.entries({moves: ['lastrespects', 'lifedew', 'riftbreaker', 'poisontail', 'direclaw', 'punishment'],
	items: ['shellbell', 'souldew', 'tatteredtale', 'galvantite']})) {
	for (const id of ids) {
		const text = mod.text.get(mod[kind].get(id));
		assert.ok(text.shortDesc, id);
		assert.equal(dex[kind].get(id).shortDesc, text.shortDesc, id);
	}
}
console.log(`Matched ${itemChecks} items and ${stoneChecks} holder/stone pairs across ${formats.length} formats, plus the move and text fixtures.`);
