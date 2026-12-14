'use strict';

const assert = require('assert').strict;
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');

describe('Teambuilder data build', () => {
	it('backfills existing data and replaces both copies when the index changes', () => {
		const buildTable = require('../build-tools/teambuilder-table');
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ps-table-'));
		const file = path.join(dir, 'teambuilder-tables.js');
		const decoded = () => zlib.brotliDecompressSync(fs.readFileSync(file + '.br'));
		try {
			buildTable(file);
			assert.deepEqual(fs.readdirSync(dir), []);
			fs.writeFileSync(file, 'exports.BattleTeambuilderTable = {};');
			buildTable(file);
			assert.deepEqual(decoded(), fs.readFileSync(file));

			fs.truncateSync(file + '.br');
			buildTable(file);
			assert.deepEqual(decoded(), fs.readFileSync(file));

			const next = 'exports.BattleTeambuilderTable = {name: "Flabébé"};\n';
			buildTable(file, next);
			assert.equal(fs.readFileSync(file, 'utf8'), next);
			assert.deepEqual(decoded(), Buffer.from(next));

			fs.writeFileSync(file, 'exports.BattleTeambuilderTable = {gen: 9};');
			fs.utimesSync(file + '.br', 1, 1);
			buildTable(file);
			assert.deepEqual(decoded(), fs.readFileSync(file));
		} finally {
			for (const name of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir, name));
			fs.rmdirSync(dir);
		}
	});
});
