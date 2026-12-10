// Dev helper: writes QR matrices as PGM images so an external decoder can check them.
'use strict';
const fs = require('fs');
const path = require('path');
const { qrMatrix } = require('../server/qr');
const outDir = process.argv[2];
const texts = process.argv.slice(3);
texts.forEach((t, i) => {
  const m = qrMatrix(t);
  const scale = 8, quiet = 4, n = (m.length + quiet * 2) * scale;
  const px = Buffer.alloc(n * n, 255);
  m.forEach((row, y) => row.forEach((c, x) => {
    if (!c) return;
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
      px[((y + quiet) * scale + dy) * n + (x + quiet) * scale + dx] = 0;
    }
  }));
  fs.writeFileSync(path.join(outDir, `q${i}.pgm`), Buffer.concat([Buffer.from(`P5 ${n} ${n} 255\n`), px]));
  console.log(i, 'version', (m.length - 17) / 4);
});
