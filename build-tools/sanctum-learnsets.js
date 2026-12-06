'use strict';

// Generate once with the Sanctified AG TeamValidator. This is source legality, NOT a
// format allowlist: a move banned in AG can be explicitly unbanned in another format.
module.exports = function sanctumLearnsets(validator) {
	const {dex} = validator;
	const moves = new Map(dex.moves.all().map(move => [dex.toID(move.name), move]));
	const hiddenPowers = [...moves].filter(([, move]) => move.id === 'hiddenpower').map(([id]) => id);
	const byStart = new Map();

	function possible(species, id, shiny, eventOnly) {
		const move = moves.get(id);
		const set = {species: species.name, ability: species.abilities[0], moves: [id], level: 100, shiny,
			evs: {hp: 1}, ivs: {hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31}};
		const sources = validator.allSources(species);
		const go = validator.validatePokemonGo(species, set, sources);
		if (move.id === 'hiddenpower' && validator.validateStats(set, species, sources, go).length) return false;
		if (validator.validateMoves(species, set.moves, sources, set).length) return false;
		const fromGo = go && !go.length && !sources.goIncompatibleMoves;
		const validSource = source => !validator.validateSource({...set}, source, sources, species);
		if (!sources.sourcesBefore && sources.sources.length) {
			return sources.sources.some(validSource) || (species.id === 'mew' && fromGo);
		}
		if (eventOnly) {
			return eventOnly.eventData.some(event => !validator.validateEvent({...set}, sources, event, eventOnly.species)) ||
				(species.gen <= 2 && validSource('7V')) || fromGo;
		}
		return true;
	}

	function startMoves(species) {
		if (byStart.has(species.id)) return byStart.get(species.id);
		const candidates = new Set();
		for (const {learnset} of dex.species.getFullLearnset(species.id)) {
			for (const id of Object.keys(learnset)) {
				if (moves.has(id)) candidates.add(id);
			}
		}
		if (candidates.has('sketch')) for (const id of moves.keys()) candidates.add(id);
		if (candidates.has('hiddenpower')) for (const id of hiddenPowers) candidates.add(id);
		const eventOnly = validator.getEventOnlyData(species);
		const result = new Map();
		for (const id of candidates) {
			// Only these forms have signatures that get replaced on changing forme in Gen 9.
			if ((species.id === 'hoopa' && id === 'hyperspacefury') ||
				(species.id === 'hoopaunbound' && id === 'hyperspacehole')) continue;
			const normal = possible(species, id, false, eventOnly);
			const shiny = possible(species, id, true, eventOnly);
			if (normal || shiny) result.set(id, (normal ? 1 : 0) | (shiny ? 2 : 0));
		}
		byStart.set(species.id, result);
		return result;
	}

	const table = {};
	for (const species of dex.species.all()) {
		const starts = species.id === 'greninjaash' ? ['greninjabond'] : [].concat(species.battleOnly || species.id).map(dex.toID);
		const abilities = {};
		const masks = new Map();
		for (const startID of starts) {
			const start = dex.species.get(startID);
			for (const [slot, name] of Object.entries(start.abilities)) {
				if (species.requiredAbility && species.requiredAbility !== name) continue;
				if (slot === 'H' && start.unreleasedHidden && validator.ruleTable.has('-unreleased') &&
					!(start.unreleasedHidden === 'Past' && validator.minSourceGen < dex.gen)) continue;
				abilities[dex.toID(name)] = slot;
			}
			for (const [id, mask] of startMoves(start)) masks.set(id, (masks.get(id) || 0) | mask);
		}
		if (masks.has('ironhead')) {
			if (species.id === 'zaciancrowned') masks.set('behemothblade', masks.get('ironhead'));
			if (species.id === 'zamazentacrowned') masks.set('behemothbash', masks.get('ironhead'));
		}
		const entry = {moves: [...masks.keys()].sort(), abilities};
		if (species.battleOnly) entry.starts = starts;
		for (const [key, mask] of [['shinyOnly', 2], ['nonshinyOnly', 1]]) {
			const restricted = entry.moves.filter(id => masks.get(id) === mask);
			if (restricted.length) entry[key] = restricted;
		}
		table[species.id] = entry;
	}
	return table;
};
