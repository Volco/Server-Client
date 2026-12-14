'use strict';

const fs = require('fs');
const zlib = require('zlib');

function writeAtomic(file, data) {
	const temp = `${file}.${process.pid}.tmp`;
	fs.writeFileSync(temp, data);
	fs.renameSync(temp, file);
}

module.exports = function buildTable(file, data) {
	const br = file + '.br';
	// A normal client build reuses the last generated index.
	if (data === undefined && !fs.existsSync(file)) return;
	if (fs.existsSync(br)) {
		const cached = fs.statSync(br);
		if (data === undefined && cached.size && cached.mtimeMs >= fs.statSync(file).mtimeMs) return;
		// Fall back to ordinary JavaScript until the replacement is ready.
		fs.unlinkSync(br);
	}
	if (data === undefined) data = fs.readFileSync(file);
	else writeAtomic(file, data);

	const compressed = zlib.brotliCompressSync(data, {
		params: {
			[zlib.constants.BROTLI_PARAM_QUALITY]: 9,
			[zlib.constants.BROTLI_PARAM_LGWIN]: 24,
		},
	});
	writeAtomic(br, compressed);
};
