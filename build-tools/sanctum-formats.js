'use strict';

// Generate picker catalogs from the same rule table and checks as Dawn's team validator.
// Species-specific learnability and rules that require multiple team members are separate.
module.exports = function sanctumFormat(validator) {
	const {dex, ruleTable: rules} = validator;
	const hackmons = !rules.has('obtainable');
	const allSpecies = dex.species.all();
	// NatDex's set hook checks historical item availability and unreleased moves, including
	// format unbans. Give it a neutral, available species so we isolate the item or move.
	const neutral = allSpecies.find(p => !p.forme && !p.isNonstandard && !rules.isBannedSpecies(p));
	const set = {name: neutral.name, species: neutral.name, ability: neutral.abilities[0], item: '', moves: []};
	const natDex = dex.formats.get('natdexmod');
	const available = (fields) => !rules.has('natdexmod') || !natDex.onValidateSet.call(validator, {...set, ...fields});
	const items = dex.items.all().filter(i => !validator.checkItem(set, i, {}) && available({item: i.name})).map(i => i.id);
	const abilities = dex.abilities.all().filter(a => !validator.checkAbility(set, a, {})).map(a => a.id);
	const moves = dex.moves.all().filter(m => (hackmons || !(m.isZ || m.isMax || m.id === 'turnlimit' || m.id === 'struggle')) &&
		!validator.checkMove(set, m, {}) && available({moves: [m.name]})).map(m => dex.toID(m.name));
	// A base-only ban can leave cosmetics legal even when they're defined only on the parent.
	const variants = allSpecies.filter(p => p.cosmeticFormes && rules.isBannedSpecies(p, p))
		.flatMap(p => p.cosmeticFormes.filter(name => !dex.data.Pokedex[dex.toID(name)]))
		.map(name => dex.species.get(name)).filter(p => p.isCosmeticForme);
	const pokemon = {};
	for (const p of allSpecies.concat(variants)) {
		if (p.id.endsWith('gmax') || rules.isBannedSpecies(p, dex.species.get(p.baseSpecies)) || !available({species: p.name})) continue;
		if (!hackmons) {
			if (p.requiredItems && !p.requiredItems.some(i => items.includes(dex.toID(i)))) continue;
			if (p.requiredMove && !moves.includes(dex.toID(p.requiredMove))) continue;
			if (p.requiredAbility && !abilities.includes(dex.toID(p.requiredAbility))) continue;
			if (p.battleOnly && [].concat(p.battleOnly).every(name => rules.isBanned('pokemon:' + dex.toID(name)))) continue;
			if (p.id === 'rayquazamega' && rules.has('megarayquazaclause')) continue;
		}
		pokemon[p.id] = p.natDexTier;
	}
	// Set-level pairs can be checked while editing. Team-wide clauses still use Validate.
	const conflicts = {};
	for (const [, , limit, bans] of rules.complexBans.values()) {
		if (limit || bans.length !== 2 || !bans.every(b => /^(move|ability):/.test(b))) continue;
		const [a, b] = bans;
		(conflicts[a] ||= []).push(b);
		(conflicts[b] ||= []).push(a);
	}
	return {pokemon, items, moves, abilities, conflicts, tera: !rules.has('terastalclause'), hackmons, doubles: validator.format.gameType === 'doubles'};
};
