const assert = require('assert').strict;
const fs = require('fs');
const vm = require('vm');
const scripts = ['src/battle-dex-data.ts', 'src/battle-dex.ts', 'src/battle-dex-search.ts', 'js/storage.js', 'js/client-teambuilder.js'].map(name => {
	const filename = require.resolve('../play.pokemonshowdown.com/' + name);
	const source = name.endsWith('.ts') ? require('@babel/core').transformFileSync(filename).code : fs.readFileSync(filename, 'utf8');
	return new vm.Script(source, {filename});
});

// Run the actual editor and storage code against a small resolved-catalog fixture.
function client(config = {}) {
	const standard = {abilities: ['hustle', 'zenmode', 'sheerforce', 'forecast', 'hydration'], items: ['dreamrelic'], tera: true};
	const context = vm.createContext({
		Room: {extend: view => view}, Popup: {extend: view => view}, Pokemon: class {},
		Config: {hostURL: '/', routes: {client: 'example.org'}, ...config}, location: {}, document: {}, navigator: {userAgent: ''},
		localStorage: {getItem: () => null}, jQuery: Object.assign(() => ({css() {}, remove() {}}), {trim: s => s.trim()}),
		BattleTeambuilderTable: {
			sanctumFormats: {gen9thecontainmentzone: {...standard, tera: false}, gen9sanctifiedag: standard,
				gen9sanctifiedmonotype: standard, gen9sanctifiedbh: {...standard, hackmons: true, abilities: ['noability']}},
			gen9sanctified: {overrideSpeciesData: {jigglypuff: {types: ['Elastic', 'Fairy']}}, overrideTier: {},
				teraTypes: ['Normal', 'Fire', 'Elastic', 'Clean', 'Water', 'Stellar'],
				overrideItemData: {testite: {megaStone: {Castform: 'Castform-Sunny'}}}, overrideMoveData: {}, overrideAbilityData: {}},
		},
		BattlePokedex: {
			dracostomp: {name: 'Dracostomp', abilities: {0: 'Hustle'}},
			dracostompdream: {name: 'Dracostomp-Dream', baseSpecies: 'Dracostomp', battleOnly: 'Dracostomp', abilities: {0: 'Inner Focus'}, requiredItem: 'Dream Relic'},
			darmanitan: {name: 'Darmanitan', abilities: {0: 'Sheer Force', H: 'Zen Mode'}},
			darmanitanzen: {name: 'Darmanitan-Zen', baseSpecies: 'Darmanitan', battleOnly: 'Darmanitan', requiredAbility: 'Zen Mode', abilities: {0: 'Zen Mode'}},
			castform: {name: 'Castform', types: ['Normal'], abilities: {0: 'Forecast'}},
			castformsunny: {name: 'Castform-Sunny', types: ['Fire'], battleOnly: 'Castform', abilities: {0: 'Forecast'}},
			charizard: {name: 'Charizard', types: ['Fire', 'Flying']},
			dratini: {name: 'Dratini', types: ['Dragon']},
			tornadus: {name: 'Tornadus', types: ['Flying']},
			garchompmega: {num: 445, name: 'Garchomp-Mega', baseSpecies: 'Garchomp', forme: 'Mega'},
			garchompmegaz: {num: 445, name: 'Garchomp-Mega-Z', baseSpecies: 'Garchomp', forme: 'Mega-Z'},
			raichumegax: {num: 26, name: 'Raichu-Mega-X', baseSpecies: 'Raichu', forme: 'Mega-X'},
			torterradawn: {num: 389, name: 'Torterra-Dawn'},
			terapagosstellar: {num: 1024, name: 'Terapagos-Stellar', baseSpecies: 'Terapagos', forme: 'Stellar'},
			gumbog: {name: 'Gumbog', cosmeticFormes: ['Gumbog-Banana'], types: ['Elastic'], abilities: {0: 'Hydration'}},
			jigglypuff: {name: 'Jigglypuff', types: ['Normal', 'Fairy']},
			ogerponwellspring: {name: 'Ogerpon-Wellspring', types: ['Grass', 'Water'], requiredTeraType: 'Water'},
		},
		BattleItems: {testite: {name: 'Testite'}}, BattleAbilities: {noability: {name: 'No Ability'}}, BattleMovedex: {},
		BattleTypeChart: {normal: {damageTaken: {}}, elastic: {damageTaken: {}}, fire: {damageTaken: {}, HPivs: {}}, crystal: {damageTaken: {}, HPivs: {}}, cosmic: {damageTaken: {}}},
	});
	context.window = context;
	context.$ = context.jQuery;
	for (const script of scripts) script.runInContext(context);
	const dex = vm.runInContext("Dex.mod('gen9sanctified')", context);
	const room = Object.assign(Object.create(context.TeambuilderRoom), {curTeam: {gen: 9, dex, format: 'gen9sanctifiedag'},
		curSet: {}, updateSetTop() {}, save() {}, update() {}, updatePokemonSprite() {}, $() { return {select() {}, html() {}}; }});
	return {room, dex, storage: context.Storage, globalDex: vm.runInContext('Dex', context), popup: context.AltFormPopup, Search: vm.runInContext('DexSearch', context)};
}

describe('Sanctum set editing', () => {
	let room, dex, storage;
	beforeEach(() => { ({room, dex, storage} = client()); });
	it('routes Containment Zone through the mod, including item overrides', () => {
		room.changeFormat('gen9thecontainmentzone');
		assert.equal(room.curTeam.dex, dex);
		assert.equal(dex.items.get('Testite').megaStone.Castform, 'Castform-Sunny');
	});
	it('uses the out-of-battle ability and required item without losing transformation requirements', () => {
		room.setPokemon('Dracostomp-Dream');
		assert.equal(room.curSet.item, 'Dream Relic');
		assert.equal(room.curSet.ability, 'Hustle');
		room.setPokemon('Darmanitan-Zen');
		assert.equal(room.curSet.ability, 'Zen Mode');
	});
	it('packs an explicit legal BH fallback instead of reviving a rejected native ability', () => {
		room.curTeam.format = 'gen9sanctifiedbh';
		room.setPokemon('Dracostomp-Dream');
		assert.equal(room.curSet.item, '');
		assert.equal(room.curSet.ability, 'No Ability');
		assert.equal(storage.unpackTeam(storage.packTeam([room.curSet]), room.curTeam.format)[0].ability, 'No Ability');
		room.curSet.ability = '';
		assert.equal(storage.unpackTeam(storage.packTeam([room.curSet]), room.curTeam.format)[0].ability, 'No Ability');
	});
	it('suggests Normal teammates after a weather Castform', () => {
		room.curTeam.format = 'gen9sanctifiedmonotype';
		room.curSetList = [{species: 'Castform-Sunny'}];
		let type;
		room.search = {engine: {addFilter: filter => { type = filter[1]; }}, find() {}};
		room.addPokemon();
		assert.equal(type, 'Normal');
	});
	it('gives the real Monotype picker both possible teammate types after Charizard', () => {
		const {room, Search} = client();
		room.curTeam.format = 'gen9sanctifiedmonotype';
		room.curSetList = [{species: 'Charizard'}];
		const engine = new Search('pokemon', room.curTeam.format);
		room.search = {engine, find() {}};
		room.addPokemon();
		assert.equal(engine.filters?.[0][1], 'Fire|Flying');
		assert.equal(engine.typedSearch.filter(['pokemon', 'dratini'], engine.filters), false);
		assert.equal(engine.typedSearch.filter(['pokemon', 'tornadus'], engine.filters), true);
	});
	it('round-trips cosmetic names, abilities and mod types without an unknown placeholder', () => {
		const set = dex.species.get('gumbogbanana');
		assert.equal(set.name, 'Gumbog-Banana');
		assert.equal(set.abilities[0], 'Hydration');
		const text = storage.exportTeam([{species: set.name, ability: 'Hydration'}], 9, false, room.curTeam.format);
		assert.ok(text.includes('Tera Type: Elastic'));
		assert.equal(storage.importTeam(text, false, room.curTeam.format)[0].species, set.name);
	});
	it('switches Gumbog cosmetics without losing the set and uses the canonical artwork URLs', () => {
		const {room, popup, storage, globalDex} = client();
		room.curSet = {species: 'Gumbog', ability: 'Hydration', item: 'Dream Relic', moves: ['Protect']};
		room.curSetList = [room.curSet];
		room.$ = () => ({eq: () => ({val() {}})});
		storage.saveTeam = () => {};
		let html;
		const view = Object.assign(Object.create(popup), {close() {}, $el: {html(value) { html = value; return this; }, css() {}}});
		view.initialize({room, curSet: room.curSet, index: 0});
		assert.ok(html.includes('/sprites/custom/gumbog-banana.png'));
		view.setForm('Banana');
		assert.deepEqual(room.curSet, {species: 'Gumbog-Banana', ability: 'Hydration', item: 'Dream Relic', moves: ['Protect']});
		assert.ok(globalDex.getTeambuilderSprite(room.curSet, 9, room.curTeam.format).includes('/sprites/custom/gumbog-banana.png'));
		assert.ok(globalDex.getPokemonIcon(room.curSet, false, room.curTeam.format).includes('/sprites/icons/gumbog-banana.png'));
	});
	it('uses the installed form, then its base or a distinct badge when there is no artwork', () => {
		const customArt = require('../build-tools/custom-sprites')({
			grotomplay: {base: 'grotom'}, skorielblackice: {base: 'skoriel'}, tectaur: {}, dracostomp: {},
		}, {custom: ['skoriel.png'], icons: ['grotom-play.png', 'skoriel.png', 'tectaur.txt']});
		const {globalDex} = client({customArt});
		assert.ok(globalDex.getPokemonIcon('Grotom-Play').includes('/icons/grotom-play.png'));
		assert.ok(globalDex.getPokemonIcon('Skoriel-Black-Ice').includes('/icons/skoriel.png'));
		const badge = globalDex.getSpriteData('Tectaur', false).url;
		assert.ok(badge.startsWith('data:image/svg+xml,'));
		assert.ok(globalDex.getPokemonIcon('Tectaur').includes(badge));
		assert.ok(globalDex.getTeambuilderSprite({species: 'Tectaur'}).includes(badge));
		assert.notEqual(globalDex.getSpriteData('Dracostomp', true).url, badge);
	});
	it('matches actual filenames on each surface even for positive numbers and absent Digimon metadata', () => {
		const customArt = require('../build-tools/custom-sprites')({
			torterradawn: {}, persianmazah: {}, cafecaracha: {}, cettoeko: {}, agumon: {},
		}, {
			custom: ['torterra-dawn.png', 'persian-mazah.PNG', 'cafécaracha.png', 'cettoekko.png', 'agumon.png'],
			icons: ['torterra_dawn.png'], 'customani-back': ['Torterra Dawn.png'],
		});
		const {globalDex} = client({customArt});
		assert.ok(globalDex.getPokemonIcon('Torterra-Dawn').includes('/icons/torterra_dawn.png'));
		assert.equal(globalDex.getSpriteData('Torterra-Dawn', false).url, '/sprites/customani-back/Torterra%20Dawn.png');
		assert.equal(globalDex.getSpriteData('Persian-Mazah', false).url, '/sprites/custom/persian-mazah.PNG');
		assert.ok(globalDex.getTeambuilderSprite({species: 'Cafécaracha', shiny: true}).includes('/custom/caf%C3%A9caracha.png'));
		assert.ok(globalDex.getPokemonIcon('Cettoeko').includes('/custom/cettoekko.png'));
		assert.equal(globalDex.getSpriteData('Agumon', true, {mod: 'digimon'}).url, '/sprites/custom/agumon.png');
		assert.ok(globalDex.getSpriteData('Garchomp-Mega', true).url.includes('/gen5/garchomp-mega.png'));
	});
	it('keeps distinct forms apart and resolves female art independently for each facing', () => {
		const customArt = require('../build-tools/custom-sprites')({
			eeveemegag: {}, roseliaaevian: {}, strelavisonswarm: {base: 'strelavison'},
		}, {
			custom: ['eevee-mega-g.png', 'roselia-aevian.png', 'roselia-aevian_f.png', 'strelavision-swarm.png', 'strelavison.png'],
			'custom-back': ['eevee-megag.png', 'roselia-aevian-female.png'],
		});
		const {globalDex} = client({customArt});
		const sprite = (name, front) => globalDex.getSpriteData(name, front, {gender: 'F'}).url;
		assert.equal(sprite('Eevee-Mega-G', false), '/sprites/custom/eevee-mega-g.png');
		assert.equal(sprite('Roselia-Aevian', true), '/sprites/custom/roselia-aevian_f.png');
		assert.equal(sprite('Roselia-Aevian', false), '/sprites/custom-back/roselia-aevian-female.png');
		assert.equal(sprite('Strelavison-Swarm', true), '/sprites/custom/strelavision-swarm.png');
	});
	it('uses available set portraits and only requests shiny variants that exist', () => {
		const {globalDex, room} = client({hostURL: 'https://dawn.test/'});
		const portrait = (species, shiny, gen = 9) =>
			globalDex.getTeambuilderSprite({species, shiny}, gen, room.curTeam.format).match(/url\(([^)]+)\)/)[1];
		for (const shiny of [false, true]) {
			const suffix = shiny ? '-shiny' : '';
			const sprites = globalDex.resourcePrefix + 'sprites/';
			assert.equal(portrait('Garchomp-Mega-Z', shiny), sprites + `gen5${suffix}/garchomp-megaz.png`);
			assert.equal(portrait('Garchomp-Mega', shiny), sprites + `dex${suffix}/garchomp-mega.png`);
			assert.equal(portrait('Terapagos-Stellar', shiny), sprites + `home-centered${suffix}/terapagos-stellar.png`);
			assert.equal(portrait('Terapagos-Stellar', shiny, 5), sprites + `gen5${suffix}/terapagos-stellar.png`);
			assert.equal(portrait('Raichu-Mega-X', shiny), sprites + 'ani/raichu-megax.gif');
			assert.equal(portrait('Torterra-Dawn', shiny), 'https://dawn.test/sprites/custom/torterra-dawn.png');
		}
	});
	it('exports the starting or forced Tera type only for Tera-enabled formats', () => {
		for (const [species, expected] of [['Jigglypuff', 'Elastic'], ['Castform-Sunny', 'Normal'], ['Ogerpon-Wellspring', 'Water']]) {
			const text = storage.exportTeam([{species}], 9, false, room.curTeam.format);
			assert.ok(text.includes('Tera Type: ' + expected), text);
			assert.ok(!storage.exportTeam([{species}], 9, false, 'gen9thecontainmentzone').includes('Tera Type:'));
		}
	});
	it('shows National Dex details and only format-legal Tera choices', () => {
		room.curSet = {species: 'Jigglypuff', happiness: 0, hpType: 'Fire'};
		let html;
		room.$chart = {html: value => { html = value; }};
		room.updateDetailsForm();
		assert.ok(html.includes('name="happiness"'));
		assert.ok(html.includes('name="hptype"'));
		assert.ok(html.includes('value="Elastic" selected'));
		assert.ok(!html.includes('value="Cosmic"'));
		const hpOptions = html.split('name="hptype"')[1].split('</select>')[0];
		assert.ok(hpOptions.includes('value="Clean"'));
		assert.ok(!hpOptions.includes('value="Crystal"'));
		assert.ok(!hpOptions.includes('value="Stellar"'));
		room.curSet.species = 'Ogerpon-Wellspring';
		room.updateDetailsForm();
		assert.ok(html.includes('&nbsp;Water'));
		assert.ok(!html.includes('name="teratype"'));
		room.curTeam.format = 'gen9thecontainmentzone';
		room.updateDetailsForm();
		assert.ok(!html.includes('name="teratype"'));
	});
	it('keeps imported happiness and Hidden Power when editing another Details field', () => {
		room.curSet = {species: 'Jigglypuff', happiness: 0, hpType: 'Fire'};
		room.$chart = {find: selector => ({val: () => selector === 'input[name=level]' ? '75' : undefined})};
		room.detailsChange({target: {name: 'level'}, preventDefault() {}, stopPropagation() {}});
		assert.equal(room.curSet.level, 75);
		assert.equal(room.curSet.happiness, 0);
		assert.equal(room.curSet.hpType, 'Fire');
	});
	it('imports allowed Tera types in the team format and respects the BH exception', () => {
		const text = 'Ogerpon-Wellspring\nTera Type: fire\n';
		assert.equal(storage.importTeam(text, false, 'gen9sanctifiedbh')[0].teraType, 'Fire');
		assert.equal(storage.importTeam(text, false, 'gen9sanctifiedag')[0].teraType, 'Water');
		assert.equal(storage.importTeam(text, false, 'gen9thecontainmentzone')[0].teraType, undefined);
		assert.equal(storage.importTeam(text, false, 'gen9customgame')[0].teraType, 'fire');
		const packed = storage.packTeam([{species: 'Ogerpon-Wellspring', teraType: 'Fire'}]);
		assert.equal(storage.importTeam(packed, false, 'gen9sanctifiedag')[0].teraType, 'Water');
		assert.equal(storage.importTeam(packed, false, 'gen9thecontainmentzone')[0].teraType, undefined);
	});
});
