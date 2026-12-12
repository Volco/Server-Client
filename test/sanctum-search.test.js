const assert = require('assert').strict;
const vm = require('vm');

// Exercise the same Babel transforms as the browser build without rewriting bundles.
const file = require.resolve('../play.pokemonshowdown.com/src/battle-dex-search.ts');
const script = require('@babel/core').transformFileSync(file).code;
const toID = s => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
function picker(type, format, set) {
	const mons = {
		mew: {types: ['Psychic'], abilities: {0: 'Synchronize'}}, magikarp: {types: ['Water']},
		charizard: {types: ['Fire', 'Flying']}, charizardmegax: {types: ['Fire', 'Dragon'], battleOnly: 'Charizard', isMega: true},
		garchomp: {abilities: {0: 'Sand Veil', H: 'Rough Skin'}},
		garchompmega: {battleOnly: 'Garchomp', isMega: true, abilities: {0: 'Tough Claws'}},
		greninja: {}, greninjabond: {}, smeargle: {}, kyuremblack: {},
		gumbog: {cosmeticFormes: ['Gumbog-Banana']}, gumbogbanana: {name: 'Gumbog-Banana', baseSpecies: 'Gumbog'},
	};
	const moves = {batonpass: {}, rockclimb: {}, strength: {}, wipe: {}, hiddenpowerice: {}, spore: {},
		shellsmash: {}, abyssallure: {}, fakeout: {}, retinabeam: {}, rubbertongue: {}, holdhands: {}, helpinghand: {},
		imprison: {}, transform: {}, sleeptalk: {}, blazekick: {}};
	for (const id in moves) moves[id] = {id, name: id, type: 'Normal', category: 'Status', flags: {}, ...moves[id]};
	const items = {buggem: {}, kingsrock: {}, charizarditex: {itemUser: ['charizard']}, leftovers: {}};
	const abilities = {synchronize: {}, commander: {}, stormdrain: {}, battlebond: {}, torrent: {}, comatose: {},
		sandveil: {name: 'Sand Veil'}, roughskin: {name: 'Rough Skin'}, toughclaws: {name: 'Tough Claws'},
		blaze: {name: 'Blaze'}, specialorder: {name: 'Special Order'}, foreignability: {}};
	const data = (entries, overrides = {}) => ({get(id) {
		id = toID(id); return {id, name: id, exists: !!entries[id], baseSpecies: id, abilities: {0: 'Storm Drain'},
			types: [], baseStats: {hp: 100}, flags: {}, ...entries[id], ...overrides[id]};
	}});
	const mod = {gen: 9, modid: 'gen9sanctified', species: data(mons), moves: data(moves, {strength: {type: 'Fighting'}}),
		items: data(items), abilities: data(abilities)};
	const dex = {...mod, modid: 'gen9', mod: () => mod, forGen: () => dex,
		hasAbility: (species, ability) => Object.values(species.abilities).includes(ability)};
	const formatData = {pokemon: {mew: 'UU', smeargle: 'PU', charizardmegax: 'OU', magikarp: 'LC', greninja: 'OU',
		garchomp: 'UUBL', garchompmega: 'UUBL'},
		conflicts: format.endsWith('bh') ? {'move:transform': ['move:imprison'], 'move:imprison': ['move:transform'],
			'ability:comatose': ['move:sleeptalk'], 'move:sleeptalk': ['ability:comatose']} : {},
		items: ['buggem', 'charizarditex', 'leftovers'], moves: Object.keys(moves).filter(m => !['abyssallure', 'batonpass'].includes(m)),
		abilities: ['synchronize', 'stormdrain', 'battlebond', 'torrent', 'comatose', 'toughclaws', 'roughskin', 'blaze'],
		doubles: format.endsWith('doubles'), hackmons: format.endsWith('bh')};
	const table = {sanctumFormats: {[format]: formatData}, gen9sanctified: {learnsets: {}, overrideTier: {},
		abilityFilters: Object.keys(abilities).filter(id => id !== 'foreignability').sort(),
		tiers: [['header', 'Uber'], 'kyuremblack', ['header', 'OU'], 'charizardmegax', 'greninja',
			['header', 'UUBL'], 'garchomp', 'garchompmega', ['header', 'UU'], 'mew',
			['header', 'PU'], 'smeargle', ['header', 'LC'], 'magikarp'],
		items: [['header', 'Popular items'], 'leftovers', ['header', 'Items'], 'kingsrock',
			['header', 'Pokémon-specific items'], 'charizarditex', ['header', 'Useless items'], 'buggem']},
		sanctumLearnsets: {mew: {moves: ['strength', 'hiddenpowerice', 'helpinghand']}, smeargle: {moves: ['wipe', 'spore']},
			greninja: {moves: ['rubbertongue'], abilities: {torrent: '0', battlebond: 'S'}}, greninjabond: {moves: []},
			charizard: {moves: ['holdhands'], shinyOnly: ['holdhands']},
			charizardmegax: {moves: [], starts: ['charizard'], abilities: {blaze: '0'}},
			garchomp: {moves: [], abilities: {sandveil: '0', roughskin: 'H'}},
			garchompmega: {moves: [], starts: ['garchomp'], abilities: {sandveil: '0', roughskin: 'H'}},
			gumbog: {moves: ['wipe']}},
		bannedAbilities: {[format]: ['commander', 'sandveil']}, bannedMegaStones: {[format]: {charizard: {charizarditex: true}}}};
	const index = Object.entries({pokemon: mons, move: moves, type: {fighting: {}, normal: {}}, ability: abilities, item: items})
		.flatMap(([kind, rows]) => Object.keys(rows).map(id => [id, kind])).sort((a, b) => a[0].localeCompare(b[0]));
	const context = {Dex: dex, toID, BattleTeambuilderTable: table, BattlePokedex: mons, BattleMovedex: moves,
		BattleAbilities: abilities, BattleItems: items, BattleAliases: {}, BattleTypeChart: {fighting: {}, normal: {}},
		BattleSearchIndex: index, BattleSearchIndexOffset: index.map(() => '')};
	context.window = context;
	vm.runInNewContext(script + ';this.Search = DexSearch', context);
	return new context.Search(type, format, set);
}
const listed = (q, kind, id) => q.results.some(r => r[0] === kind && r[1] === id);

describe('Sanctum search', () => {
	it('shows legal Pokémon under their ranked tier headings when browsing', () => {
		const q = picker('pokemon', 'gen9sanctifiedou'); q.find('');
		assert.deepEqual(Array.from(q.results, r => r[1]),
			['', 'OU', 'charizardmegax', 'greninja', 'UUBL', 'garchomp', 'garchompmega', 'UU', 'mew', 'PU', 'smeargle', 'LC', 'magikarp']);
	});
	it('shows only the holder’s items above the nonempty ranked item sections', () => {
		const q = picker('item', 'gen9sanctifiedbh', 'charizard'); q.find('');
		assert.deepEqual(Array.from(q.results, r => r[1]),
			['Specific to charizard', 'charizarditex', 'Popular items', 'leftovers', 'Useless items', 'buggem']);
	});
	it('uses resolved pools, including Containment Zone, before the first exact lookup', () => {
		const q = picker('pokemon', 'gen9thecontainmentzone');
		q.find(''); assert.equal(q.dex.modid, 'gen9sanctified');
		assert.equal(q.getTier({id: 'mew'}), 'UU'); assert(listed(q, 'pokemon', 'mew'));
		assert(!listed(q, 'pokemon', 'kyuremblack'));
		const item = picker('item', 'gen9sanctifiedou', 'charizard');
		item.find('kingsrock'); assert(item.illegalLabel('kingsrock')); assert.equal(item.illegalLabel('buggem'), null);
		assert.equal(item.illegalLabel('charizarditex'), 'Mega form banned');
		const ability = picker('ability', 'gen9sanctifiedbh', 'mew'); ability.find('');
		assert(listed(ability, 'ability', 'stormdrain')); assert(!listed(ability, 'ability', 'commander'));
	});
	it('shows banned ability filters and their natural users without making the ability legal', () => {
		for (const format of ['gen9sanctifiedou', 'gen9sanctifiedbh']) {
			const q = picker('pokemon', format);
			q.find('Sand Veil');
			assert(listed(q, 'ability', 'sandveil'));
			assert.equal(q.illegalLabel('sandveil', 'ability'), 'Banned');
			assert(listed(q, 'pokemon', 'garchomp')); assert(!listed(q, 'pokemon', 'mew'));
			q.addFilter(['ability', 'Sand Veil']); q.find('');
			assert(listed(q, 'pokemon', 'garchompmega')); assert(!listed(q, 'pokemon', 'mew'));
			const editor = picker('ability', format, 'garchompmega'); editor.find('sandveil');
			assert.equal(editor.illegalLabel('sandveil'), 'Banned');
		}
	});
	it('matches Mega and starting abilities in previews and filters, but only offers starting abilities on the set', () => {
		const q = picker('pokemon', 'gen9sanctifiedou'); q.find('Tough Claws');
		assert(listed(q, 'pokemon', 'garchompmega'));
		q.addFilter(['ability', 'Tough Claws']); q.find('garchomp');
		assert(listed(q, 'pokemon', 'garchompmega')); assert(!listed(q, 'pokemon', 'garchomp'));
		q.addFilter(['ability', 'Rough Skin']); q.find('');
		assert(listed(q, 'pokemon', 'garchompmega'));
		const editor = picker('ability', 'gen9sanctifiedou', 'garchompmega'); editor.find('');
		assert.deepEqual(Array.from(editor.results.filter(r => r[0] === 'ability'), r => r[1]), ['roughskin']);
	});
	it('previews an exact ability ahead of a partial move match', () => {
		const q = picker('pokemon', 'gen9sanctifiedou'); q.find('Blaze');
		assert.equal(q.results[1][1], 'blaze');
		assert(listed(q, 'move', 'blazekick'));
		assert(listed(q, 'pokemon', 'charizardmegax'));
	});
	it('includes banned and transformation-only filters in the Abilities column without leaking other mods', () => {
		const q = picker('pokemon', 'gen9thecontainmentzone');
		q.toggleSort('ability'); q.find('');
		assert(listed(q, 'ability', 'sandveil')); assert(listed(q, 'ability', 'specialorder'));
		assert(!listed(q, 'ability', 'foreignability'));
		q.find('Special Order'); assert(listed(q, 'ability', 'specialorder'));
		q.find('foreignability'); assert(!listed(q, 'ability', 'foreignability'));
	});
	it('intersects format and species legality, but not in Hackmons', () => {
		const q = picker('move', 'gen9sanctifiedou', 'mew'); q.find('');
		assert(listed(q, 'move', 'hiddenpowerice')); assert(!listed(q, 'move', 'rockclimb')); assert(q.illegalLabel('batonpass'));
		const bh = picker('move', 'gen9sanctifiedbh', 'magikarp'); bh.find('');
		assert(listed(bh, 'move', 'spore')); assert(!listed(bh, 'move', 'abyssallure'));
		const combo = picker('move', 'gen9sanctifiedbh', {species: 'Mew', moves: ['Imprison']}); combo.find('');
		assert(!listed(combo, 'move', 'transform')); assert(listed(bh, 'move', 'transform'));
		for (const [ability, legal] of [['Sturdy', true], ['Comatose', false]]) {
			const q = picker('move', 'gen9sanctifiedbh', {species: 'Mew', ability, moves: []}); q.find('sleeptalk');
			assert.equal(!q.illegalLabel('sleeptalk'), legal);
		}
	});
	it('uses the selected ability and shiny state, without ruling out other sets in reverse searches', () => {
		for (const [ability, legal] of [['Torrent', true], ['Battle Bond', false]]) {
			const q = picker('move', 'gen9sanctifiedou', {species: 'Greninja', ability, moves: []}); q.find('');
			assert.equal(listed(q, 'move', 'rubbertongue'), legal);
			const reverse = picker('pokemon', 'gen9sanctifiedou');
			reverse.addFilter(['ability', ability]); reverse.addFilter(['move', 'Rubber Tongue']); reverse.find('greninja');
			assert.equal(listed(reverse, 'pokemon', 'greninja'), legal);
		}
		for (const shiny of [true, false]) {
			const q = picker('move', 'gen9sanctifiedou', {species: 'Charizard', shiny, moves: []}); q.find('');
			assert.equal(listed(q, 'move', 'holdhands'), shiny);
		}
	});
	it('retains filters on text refinements, uses the mod for type previews and the game type for ranking', () => {
		const q = picker('pokemon', 'gen9sanctifiedou'); q.addFilter(['move', 'Wipe']); q.find('');
		assert(listed(q, 'pokemon', 'smeargle')); q.find('magikarp'); assert(!listed(q, 'pokemon', 'magikarp'));
		const moves = picker('move', 'gen9sanctifieddoubles', 'mew'); moves.find('');
		assert.equal(moves.results.slice(0, moves.results.findIndex(r => r[1] === 'helpinghand')).filter(r => r[0] === 'header').pop()[1], 'Moves');
		moves.find('fightingtype'); assert(listed(moves, 'move', 'strength'));
		moves.addFilter(['type', 'Normal']); moves.find('strength'); assert(!listed(moves, 'move', 'strength'));
	});
	it('keeps learnability on a named cosmetic form, without inheriting arbitrary foreign forms', () => {
		const gum = picker('move', 'gen9sanctifiedou', 'gumbogbanana'); gum.find('wipe'); assert.equal(gum.illegalLabel('wipe'), null);
		const foreign = picker('move', 'gen9sanctifiedou', 'gumbognonexistent'); foreign.find('wipe'); assert(foreign.illegalLabel('wipe'));
	});
	it('does not admit a Mega which loses the required Monotype team type', () => {
		const q = picker('pokemon', 'gen9sanctifiedmonotype'); q.addFilter(['type', 'Dragon']); q.find('charizardmegax');
		assert(!listed(q, 'pokemon', 'charizardmegax'));
		const ok = picker('pokemon', 'gen9sanctifiedmonotype'); ok.addFilter(['type', 'Fire']); ok.find('charizardmegax');
		assert(listed(ok, 'pokemon', 'charizardmegax'));
	});
});

// The ordinary client suite has no server dependency. In a full Dawn build, exercise
// the generator against actual learnset and event data as well as the picker fixtures.
if (process.env.DAWN_PATH) {
	describe('Sanctum learnset generation (Dawn)', () => {
		it('resolves Sketch, transfer restrictions, forms, event conditions and typed Hidden Power', function () {
			this.timeout(30000);
			const {TeamValidator} = require(require('path').resolve(process.env.DAWN_PATH, 'dist/sim/team-validator'));
			const validator = TeamValidator.get('gen9sanctifiedag');
			const table = require('../build-tools/sanctum-learnsets')(validator);
			for (const [species, allowed, rejected] of [
				['smeargle', 'wipe', 'darkvoid'], ['mew', 'hiddenpowerice', 'rockclimb'],
				['infernapesanctified', 'fakeout', 'retinabeam'], ['kyuremblack', 'fusionbolt', 'retinabeam'],
				['tatsugiridroopymega', 'surf', 'shellsmash'], ['ogerpon', 'hiddenpowerpoison', 'hiddenpowerice'],
				['hoopa', 'hyperspacehole', 'hyperspacefury'], ['hoopaunbound', 'hyperspacefury', 'hyperspacehole'],
			]) {
				assert(table[species].moves.includes(allowed), `${species}: ${allowed}`);
				assert(!table[species].moves.includes(rejected), `${species}: ${rejected}`);
			}
			assert(table.charizard.shinyOnly.includes('holdhands'));
			assert(table.rockruffdusk.moves.includes('happyhour')); assert(!table.rockruff.moves.includes('happyhour'));
			assert(table.greninja.moves.includes('rubbertongue')); assert(!table.greninjabond.moves.includes('rubbertongue'));
			assert(table.necrozmaultra.moves.includes('photongeyser'));
			assert(table.floetteeternal.moves.includes('lightofruin')); // AG bans the move; OU explicitly allows it.
		});
	});
}
