'use strict';

// Keep artwork independent of the picker: battles can send species from mods
// that aren't in the shared client Pokédex. Several reuse a national dex number.
function catalog(dex) {
	const {toID} = dex;
	const standard = dex.data.Pokedex;
	const regular = new Set();
	const species = {};
	for (const [id, entry] of Object.entries(standard)) {
		if (entry.num <= 0) continue;
		regular.add(id);
		for (const form of entry.cosmeticFormes || []) regular.add(toID(form));
	}
	for (const mod of new Set(dex.formats.all().map(format => format.mod))) {
		for (const [id, entry] of Object.entries(dex.mod(mod).data.Pokedex)) {
			const name = toID(entry.name);
			if (!regular.has(name) && !species[name]) {
				const base = name !== id ? id : toID(entry.baseSpecies || entry.name.split('-')[0]);
				species[name] = {base: base !== name ? base : undefined};
				const format = dex.data.FormatsData[id];
				if (standard[id] && format && format.isNonstandard === 'CAP') {
					species[name].gen5 = entry.name.toLowerCase();
				}
				// Rebalanced uses a shorter ID for the standard Curly Mega.
				if (name === 'tatsugirimega') species[name].gen5 = 'tatsugiri-curlymega';
			}
			for (const form of entry.cosmeticFormes || []) {
				if (!regular.has(toID(form))) species[toID(form)] = {base: id};
			}
		}
	}
	return species;
}

// Only use alternate spellings when there isn't a file under the current ID.
const aliases = {
	burvulant: 'burvulent', cettoeko: 'cettoekko', dafdaence: 'dafdaencer', eeveeon: 'eeveon',
	florgesreborn: 'rebornflorges', ganerth: 'ganearth', mareepaevian: 'mareepaevianback',
	rhytjum: 'rhytjumfront', tzartarus: 'tzatarus', veramica: 'veramicam', verditern: 'veriditern',
	shyleonterrestrial: 'shyleonterrastrial', strelavisonswarm: 'strelavisionswarm', switza: 'switzo',
	unfezantaevian: 'unfezantaevianmale', unfezantaevianf: 'unfezantaevianfemale',
	magcargomegau: 'magcargomega', cacturnemegau: 'cacturnemega', saboltxenoversal: 'saboltx',
	pokestargiantpropo1: 'pokestargiantprop', pokestargiantpropo2: 'pokestargiant2prop',
	pokestarufopropu1: 'pokestarufoprop',
	// Insurgence and Worlds Collide use different names for the same forms.
	beldumdeltar: 'beldumdeltaruin', beldumdeltas: 'beldumdeltaspider',
	metagrossdeltar: 'metagrossdeltaruin', metagrossdeltas: 'metagrossdeltaspider',
	metagrossdeltarmega: 'metagrossdeltaruinmega', metagrossdeltasmega: 'metagrossdeltaspidermega',
	metagrossdeltarcrystal: 'metagrossdeltaruinmegacrystal', meloettadeltamime: 'meloettadelta',
	crustledeltab: 'crustledeltaberry', crustledeltac: 'crustledeltacake', emolgadeltafired: 'emolgadeltablaze',
	lilligantdeltaf: 'lilligantdeltafairy', lilligantdeltaw: 'lilligantdeltawater',
	flygonarmor: 'flygonarmored', leavannyarmor: 'leavannyarmored', tyranitararmor: 'tyranitararmored',
	volcaronadeltaarmor: 'volcaronadeltaarmored', zekromarmor: 'zekromarmored', mewtwoarmor: 'mewtwoarmored',
};

const folders = ['custom', 'custom-back', 'customani', 'customani-back', 'icons'];

// Store the actual, case-sensitive filename, never a reconstructed URL. The
// five directories on the host are independent, particularly for back sprites.
module.exports = function customSprites(species, files) {
	const sets = new Map();
	for (const folder of folders) {
		for (const file of (files[folder] || []).sort()) {
			if (!/\.png$/i.test(file) || /[\\/]/.test(file)) continue;
			const stem = file.replace(/(?:\.pn)?\.png$/i, '');
			const id = stem.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '');
			// The old Fields eevee-megag is not Insurgence's eevee-mega-g.
			if (stem.startsWith('eevee-megag')) continue;
			if (!sets.has(id)) sets.set(id, {});
			const set = sets.get(id);
			if (!set[folder] || stem === id) {
				set[folder] = encodeURIComponent(file).replace(/['()]/g, c => '%' + c.charCodeAt(0).toString(16));
			}
		}
	}
	function resolve(id, alias = aliases[id]) {
		const set = Object.assign({}, sets.get(alias), sets.get(id));
		if (!Object.keys(set).length) return;
		// Most species share one filename across all directories.
		return folders.every(folder => set[folder] === set.custom) ? set.custom : set;
	}
	const art = {};
	for (const [id, {base, gen5}] of Object.entries(species)) {
		const parent = species[base];
		art[id] = resolve(id) || (gen5 ? {gen5} : resolve(base) || (parent && resolve(parent.base)) || null);
		// A separate -F species (e.g. Beakraft-F) isn't a gender variant.
		const female = resolve(id + 'female', species[id + 'f'] ? null : id + 'f');
		if (female) art[id + '-f'] = female;
	}
	return art;
};

module.exports.catalog = catalog;
module.exports.folders = folders;
