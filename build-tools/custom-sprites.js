'use strict';

// The sprite directories live on the host, outside Git. Record only exceptions to
// the usual species ID so adding artwork takes effect on the next client build.
module.exports = function customSprites(pokedex, files) {
	const toID = name => name.toLowerCase().replace(/[^a-z0-9]/g, '');
	const names = new Map();
	for (const file of files) {
		if (!/^[a-zA-Z0-9-]+\.png$/.test(file)) continue;
		const name = file.slice(0, -4);
		const id = toID(name);
		if (!names.has(id) || name === id) names.set(id, name);
	}
	const overrides = {};
	for (const id in pokedex) {
		const species = pokedex[id];
		// Ordinary species use the icon sheet and the regular dex sprites.
		if (species.num > 0 && species.num <= 1025 && !/aevian|sanctified|mega[gr]$|^silvally(clean|elastic)$/.test(id)) continue;
		const base = species.baseSpecies ? toID(species.baseSpecies) : id;
		const name = names.get(id) || names.get(base);
		if (name !== id || species.forme) overrides[id] = name || null;
		for (const form of species.cosmeticFormes || []) {
			const formid = toID(form);
			overrides[formid] = names.get(formid) || name || null;
		}
	}
	return overrides;
};
