'use strict';
// Entry point: `node server/index.js [--open] [--port 3000]`.

const { exec } = require('child_process');
const { createGameServer, lanAddresses } = require('./hub');

const args = process.argv.slice(2);
const portArg = args.indexOf('--port');
let port = Number(portArg >= 0 ? args[portArg + 1] : process.env.PORT) || 3000;
const shouldOpen = args.includes('--open');

function openBrowser(url) {
  const cmd =
    process.platform === 'win32'
      ? `start "" "${url}"`
      : process.platform === 'darwin'
        ? `open "${url}"`
        : `xdg-open "${url}"`;
  exec(cmd, () => {});
}

async function main() {
  const game = createGameServer();
  for (let tries = 0; ; tries++) {
    try {
      await game.listen(port);
      break;
    } catch (e) {
      if (e.code === 'EADDRINUSE' && tries < 10) {
        port++;
        continue;
      }
      throw e;
    }
  }
  const lan = lanAddresses();
  const tvUrl = `http://localhost:${port}/tv`;
  const line = '='.repeat(56);
  console.log(line);
  console.log('  KURUMSAL KAOS çalışıyor!');
  console.log(line);
  console.log(`  TV / bilgisayar ekranı : ${tvUrl}`);
  if (lan.length) {
    console.log(`  Telefonlar için adres  : http://${lan[0].address}:${port}`);
    lan.slice(1, 3).forEach((a) => console.log(`  (olmazsa bunu dene)     : http://${a.address}:${port}`));
  } else {
    console.log('  Uyarı: Wi-Fi ağı bulunamadı. Bilgisayar ve telefonlar aynı ağda olmalı.');
  }
  console.log('');
  console.log('  Windows "erişime izin ver" diye sorarsa "İzin ver" de.');
  console.log('  Oyunu kapatmak için bu pencereyi kapat.');
  console.log(line);
  if (shouldOpen) openBrowser(tvUrl);
}

main().catch((e) => {
  console.error('Sunucu başlatılamadı:', e.message);
  process.exitCode = 1;
});
