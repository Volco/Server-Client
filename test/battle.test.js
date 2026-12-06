const assert = require('assert').strict;

window = global;

require('../play.pokemonshowdown.com/js/battle-dex-data.js');
require('../play.pokemonshowdown.com/js/battle-dex.js');
require('../play.pokemonshowdown.com/js/battle-scene-stub.js');
// global.BattleText = require('../play.pokemonshowdown.com/data/text.js').BattleText;
require('../play.pokemonshowdown.com/js/battle-text-parser.js');
require('../play.pokemonshowdown.com/js/battle.js');

describe('Mega formes', () => {
	it('recognizes Mega-Z and preserves the starting forme for gendered Megas', () => {
		const chomp = new Species('garchompmegaz', 'Garchomp-Mega-Z', {baseSpecies: 'Garchomp', forme: 'Mega-Z', gen: 9});
		assert.equal(chomp.isMega, true);
		assert.equal(chomp.battleOnly, 'Garchomp');
		const cat = new Species('meowsticfmega', 'Meowstic-F-Mega', {baseSpecies: 'Meowstic', forme: 'F-Mega', battleOnly: 'Meowstic-F'});
		assert.equal(cat.isMega, true);
		assert.equal(cat.battleOnly, 'Meowstic-F');
	});

	it('selects a starting ability allowed by the team format when adding a Mega', () => {
		const base = new Species('garchomp', 'Garchomp', {abilities: {0: 'Sand Veil', H: 'Rough Skin'}});
		const mega = new Species('garchompmegaz', 'Garchomp-Mega-Z', {
			baseSpecies: 'Garchomp', forme: 'Mega-Z', abilities: {0: 'Levitate'}, requiredItem: 'Garchompite Z',
		});
		const ui = {extend: view => view};
		const context = {
			Room: ui, Popup: ui, jQuery: {}, toID,
			BattleTeambuilderTable: {bannedAbilities: {gen9sanctifiedou: ['sandveil']}},
		};
		context.window = context;
		const script = require.resolve('../play.pokemonshowdown.com/js/client-teambuilder.js');
		require('vm').runInNewContext(require('fs').readFileSync(script, 'utf8'), context);
		const species = new Map([[base.name, base], [mega.name, mega]]);
		for (const [format, expected] of [['gen9sanctifiedou', 'Rough Skin'], ['gen9customgame', 'Sand Veil']]) {
			const room = Object.assign(Object.create(context.TeambuilderRoom), {
				curTeam: {format, dex: {species}}, curSet: {}, updateSetTop() {},
			});
			room.setPokemon(mega.name);
			assert.equal(room.curSet.ability, expected);
			assert.equal(room.curSet.item, 'Garchompite Z');
		}
	});
});

describe('Sanctified Pokémon picker', () => {
	function makeSearch(format) {
		const table = {
			gen9doubles: {tiers: ['gengar'], formatSlices: {DOU: 0, DUU: 1}},
			gen9sanctified: {
				tiers: ['gengarmega', 'lucariomega', 'lucariomegaz', 'gengar', 'tatsugiricurlymega'],
				formatSlices: {AG: 0, Uber: 0, OU: 3, UU: 4},
				doublesPokemon: {gengar: 'OU', heatranmega: 'OU', lucariomega: 'Uber', lucariomegaz: 'Uber', tatsugiricurlymega: 'UU'},
				monotypePokemon: {gengar: 'OU', lucariomegaz: 'Uber', tatsugiricurlymega: 'UU'},
			},
		};
		const context = {
			Dex, toID, BattleTeambuilderTable: table, window: {BattleTeambuilderTable: table},
			BattlePokedex: {gengar: {}, gengarmega: {}, heatranmega: {}, lucariomega: {}, lucariomegaz: {}, tatsugiricurlymega: {}, tatsugirimega: {}},
			BattleAliases: {tatsugirimega: 'Tatsugiri-Curly-Mega'},
			BattleSearchIndex: [['tatsugiricurlymega', 'pokemon'], ['tatsugirimega', 'pokemon'], ['zacian', 'pokemon']],
			BattleSearchIndexOffset: ['', '', ''],
		};
		const script = require.resolve('../play.pokemonshowdown.com/js/battle-dex-search.js');
		require('vm').runInNewContext(require('fs').readFileSync(script, 'utf8'), context);
		return new context.DexSearch('pokemon', format);
	}

	it('uses the Doubles species pool for the list and legality badges', () => {
		const search = makeSearch('gen9sanctifieddoubles');
		search.find('');
		const listed = search.results.filter(([type]) => type === 'pokemon').map(([, id]) => id);
		for (const id of ['gengar', 'heatranmega', 'lucariomega', 'lucariomegaz']) {
			assert.ok(listed.includes(id), id);
			assert.equal(search.illegalLabel(id), null);
		}
		assert.equal(search.getTier({id: 'lucariomegaz'}), 'Uber');
		assert.ok(!listed.includes('gengarmega'));
		assert.equal(search.illegalLabel('gengarmega'), 'Illegal');
		search.setType('pokemon', 'gen9doublesou');
		search.find('');
		assert.equal(search.illegalLabel('heatranmega'), 'Illegal');
	});

	it('distinguishes Monotype form bans from tiers and Doubles bans', () => {
		const search = makeSearch('gen9sanctifiedmonotype');
		search.find('');
		for (const id of ['gengarmega', 'lucariomega']) {
			assert.equal(search.illegalLabel(id), 'Illegal', id);
			assert.ok(!search.results.some(([type, value]) => type === 'pokemon' && value === id));
		}
		for (const id of ['gengar', 'lucariomegaz']) {
			assert.equal(search.illegalLabel(id), null, id);
			assert.ok(search.results.some(([type, value]) => type === 'pokemon' && value === id));
		}
	});

	it('returns one canonical Mega Tatsugiri for both broad and alias-only searches', () => {
		for (const format of ['ou', 'uu', 'ubers', 'ag', 'monotype', 'doubles']) {
			const search = makeSearch('gen9sanctified' + format);
			search.find('');
			for (const query of ['tatsugiri', 'tatsugirim']) {
				search.find(query);
				assert.equal(search.results.filter(([type]) => type === 'pokemon').map(([, id]) => id).join(), 'tatsugiricurlymega', format);
			}
		}
	});

	it('renders the Mega ability from the selected format', () => {
		const dex = Object.assign(Object.create(Dex), {getPokemonIcon: () => '', getTypeIcon: () => ''});
		const context = {Dex: dex, toID, window: {}, jQuery: {}, BattleLog: {escapeHTML: text => text}};
		const script = require.resolve('../play.pokemonshowdown.com/js/search.js');
		require('vm').runInNewContext(require('fs').readFileSync(script, 'utf8'), context);
		const picker = Object.create(context.window.BattleSearch.prototype);
		const mega = new Species('garchompmega', 'Garchomp-Mega', {abilities: {0: 'Tough Claws'}, forme: 'Mega'});
		picker.engine = {dex: {gen: 9, species: new Map([[mega.id, mega]])}, getTier: () => 'Uber'};
		assert.match(picker.renderRow(mega.id, 'pokemon'), /Tough Claws/);
	});
});

describe('Ability picker', () => {
	it('labels the same ability differently when the team format changes', () => {
		const context = {
			Dex, toID, BattleAbilities: {commander: {}, stormdrain: {}},
			window: {BattleTeambuilderTable: {bannedAbilities: {gen9sanctifieddoubles: ['commander']}}},
		};
		const script = require.resolve('../play.pokemonshowdown.com/js/battle-dex-search.js');
		require('vm').runInNewContext(require('fs').readFileSync(script, 'utf8'), context);
		const search = new context.DexSearch('ability', 'gen9sanctifieddoubles');
		search.find('');
		assert.ok(search.results.some(([type, id]) => type === 'ability' && id === 'commander'));
		assert.equal(search.illegalLabel('commander'), 'Banned');
		assert.equal(search.illegalLabel('stormdrain'), null);
		search.setType('ability', 'gen9sanctifiedou');
		search.find('');
		assert.equal(search.illegalLabel('commander'), null);
	});
});

describe('Mega Stone picker', () => {
	it('warns only for the banned holder, stone, and format combination', () => {
		const table = {bannedMegaStones: {gen9sanctifiedou: {lucario: {lucarionitez: true}}}};
		const context = {Dex, toID, window: {BattleTeambuilderTable: table}};
		const script = require.resolve('../play.pokemonshowdown.com/js/battle-dex-search.js');
		require('vm').runInNewContext(require('fs').readFileSync(script, 'utf8'), context);
		const search = new context.DexSearch('item', 'gen9sanctifiedou', 'lucario');
		assert.equal(search.illegalLabel('lucarionitez'), 'Mega form banned');
		assert.equal(search.illegalLabel('leftovers'), null);
		search.setType('item', 'gen9sanctifiedou', {species: 'Garchomp'});
		assert.equal(search.illegalLabel('lucarionitez'), null);
		search.setType('item', 'gen9sanctifiedubers', {species: 'Lucario'});
		assert.equal(search.illegalLabel('lucarionitez'), null);
	});
});

describe('Held Mega Stones', () => {
	let pokedex, items, moves;
	beforeEach(() => {
		[pokedex, items, moves] = [window.BattlePokedex, window.BattleItems, window.BattleMovedex];
		window.BattlePokedex = {...require('../data/pokedex').BattlePokedex, garchompmegaz: {
			name: 'Garchomp-Mega-Z', baseSpecies: 'Garchomp', forme: 'Mega-Z', types: ['Dragon'], abilities: {0: 'Levitate'},
		}};
		window.BattleItems = {...require('../data/items').BattleItems,
			garchompitez: {name: 'Garchompite Z', megaStone: {Garchomp: 'Garchomp-Mega-Z'}},
			diancite: {name: 'Diancite', megaStone: {Diancie: 'Diancie-Mega'}},
		};
		window.BattleMovedex = {...require('../data/moves').BattleMovedex};
	});
	afterEach(() => {
		[window.BattlePokedex, window.BattleItems, window.BattleMovedex] = [pokedex, items, moves];
	});

	it('tracks the Mega ability from the battle log', () => {
		for (const [forme, stone, ability] of [
			['Garchomp-Mega-Z', 'Garchompite Z', 'Levitate'],
			['Garchomp', 'Pinsirite', 'Aerilate'], // Mix and Mega, using an older item table
		]) {
			const battle = new Battle({debug: true, log: [
				'|gen|9', '|start', '|switch|p1a: Garchomp|Garchomp, M|100/100',
				`|detailschange|p1a: Garchomp|${forme}, M`, `|-mega|p1a: Garchomp|Garchomp|${stone}`,
			]});
			assert.equal(battle.p1.active[0].ability, ability);
		}
	});

	it('suggests the same EVs for Diancite as for Mega Diancie without changing the set', () => {
		require('../play.pokemonshowdown.com/js/battle-tooltips.js');
		const guesser = new BattleStatGuesser('gen9sanctifiedou');
		const set = Object.freeze({species: 'Diancie', item: 'Diancite', moves: ['Moonblast', 'Earth Power', 'Power Gem', 'Psychic']});
		const expected = guesser.guess({...set, species: 'Diancie-Mega'});
		assert.equal(expected.evs.spe, 252);
		assert.deepEqual(guesser.guess(set).evs, expected.evs);
		assert.equal(guesser.guess({...set, item: 'Garchompite Z'}).evs.spe, 0);
	});

	it('filters the next Monotype teammate by the type retained after Mega Evolution', () => {
		const ui = {extend: view => view};
		const context = {Dex, toID, Room: ui, Popup: ui, jQuery: {}, BattleAliases: {}, ...require('../data/search-index')};
		context.window = context;
		for (const name of ['battle-dex-search', 'client-teambuilder']) {
			const script = require.resolve(`../play.pokemonshowdown.com/js/${name}.js`);
			require('vm').runInNewContext(require('fs').readFileSync(script, 'utf8'), context);
		}
		const format = 'gen9sanctifiedmonotype';
		const engine = new context.DexSearch('pokemon', format);
		const room = Object.assign(Object.create(context.TeambuilderRoom), {
			curTeam: {format, gen: 9, dex: Dex}, curSetList: [{species: 'Garchomp', item: 'Garchompite Z'}],
			update() {}, $: () => ({select() {}}), search: {engine, find() {}},
		});
		room.addPokemon();
		assert.equal(engine.filters?.[0].join(':'), 'type:Dragon');
		engine.find('hippowdon');
		assert.ok(!engine.results.some(([type, id]) => type === 'pokemon' && id === 'hippowdon'));
		engine.find('haxorus');
		assert.ok(engine.results.some(([type, id]) => type === 'pokemon' && id === 'haxorus'));
	});
});

describe('Battle', () => {

	it('should process a bunch of messages properly', () => {
		let battle = new Battle({
			debug: true,
			log: [
				"|init|battle",
				"|title|FOO vs. BAR",
				"|j|FOO",
				"|j|BAR",
				"|request|",
				"|player|p1|FOO|169",
				"|player|p2|BAR|265",
				"|teamsize|p1|6",
				"|teamsize|p2|6",
				"|gametype|singles",
				"|gen|7",
				"|tier|[Gen 7] Random Battle",
				"|rated|",
				"|seed|",
				"|rule|Sleep Clause Mod: Limit one foe put to sleep",
				"|rule|HP Percentage Mod: HP is shown in percentages",
				"|",
				"|start",
				"|switch|p1a: Leafeon|Leafeon, L83, F|100/100",
				"|switch|p2a: Gliscor|Gliscor, L77, F|242/242",
				"|turn|1",
			],
		});

		let p1 = battle.sides[0];
		let p2 = battle.sides[1];

		assert(p1.name === 'FOO');
		let p1leafeon = p1.pokemon[0];
		assert(p1leafeon.ident === 'p1: Leafeon');
		assert(p1leafeon.details === 'Leafeon, L83, F');
		assert(p1leafeon.hp === 100);
		assert(p1leafeon.maxhp === 100);
		assert(p1leafeon.isActive());
		assert.deepEqual(p1leafeon.moveTrack, []);

		assert(p2.name === 'BAR');
		let p2gliscor = p2.pokemon[0];
		assert(p2gliscor.ident === 'p2: Gliscor');
		assert(p2gliscor.details === 'Gliscor, L77, F');
		assert(p2gliscor.hp === 242);
		assert(p2gliscor.maxhp === 242);
		assert(p2gliscor.isActive());
		assert.deepEqual(p2gliscor.moveTrack, []);

		for (const line of [
			"|",
			"|switch|p2a: Kyurem|Kyurem-White, L73|303/303",
			"|-ability|p2a: Kyurem|Turboblaze",
			"|move|p1a: Leafeon|Knock Off|p2a: Kyurem",
			"|-damage|p2a: Kyurem|226/303",
			"|-enditem|p2a: Kyurem|Leftovers|[from] move: Knock Off|[of] p1a: Leafeon",
			"|",
			"|upkeep",
			"|turn|2",
			"|inactive|Time left: 150 sec this turn | 740 sec total",
		]) {
			battle.add(line);
		}

		assert(!p2gliscor.isActive());
		let p2kyurem = p2.pokemon[1];
		assert(p2kyurem.ident === 'p2: Kyurem');
		assert(p2kyurem.details === 'Kyurem-White, L73');
		assert(p2kyurem.hp === 226);
		assert(p2kyurem.maxhp === 303);
		assert(p2kyurem.isActive());
		assert(p2kyurem.item === '');
		assert(p2kyurem.prevItem === 'Leftovers');

		assert.deepEqual(p1leafeon.moveTrack, [['Knock Off', 1]]);
	});
});

describe('Text parser', () => {
	it.skip('should process messages correctly', () => {
		let parser = new BattleTextParser();

		assert.equal(parser.extractMessage(`|-activate|p2a: Cool.|move: Skill Swap|Speed Boost|Cute Charm|[of] p1a: Speedy`), `[The opposing Cool.'s Speed Boost]
[Speedy's Cute Charm]
  The opposing Cool. swapped Abilities with its target!
`);
		assert.equal(parser.extractMessage(`|-activate|p2a: Cool.|move: Skill Swap|p1a: Speedy|[ability]Speed Boost|[ability2]Cute Charm`), `[The opposing Cool.'s Speed Boost]
[Speedy's Cute Charm]
  The opposing Cool. swapped Abilities with its target!
`);
		assert.equal(parser.extractMessage(`|move|p2a: Palkia|Swagger|p1a: Shroomish
|-boost|p1a: Shroomish|atk|2
|-start|p1a: Shroomish|confusion
|-activate|p1a: Shroomish|confusion
|move|p1a: Shroomish|Power-Up Punch|p2a: Palkia
`), `
The opposing Palkia used **Swagger**!
  Shroomish's Attack rose sharply!
  Shroomish became confused!

  Shroomish is confused!
Shroomish used **Power-Up Punch**!
`);
	});
});
