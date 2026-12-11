'use strict';
// Entry point: node server/index.js [--port 3000] [--https] [--open]
//   --https  serve phones over https/wss with certs/cert.pem + certs/key.pem
//            (make them with `npm run cert`). Only needed for tilt (gyro) control.
//   --open   open the TV screen in the browser

const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const { createGameServer, lanAddresses } = require('./hub');

const args = process.argv.slice(2);
const argValue = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
let port = Number(argValue('--port') || process.env.PORT) || 3000;
const wantHttps = args.includes('--https');
const shouldOpen = args.includes('--open');
const CERT_DIR = path.join(__dirname, '..', 'certs');

function openBrowser(url) {
  const cmd =
    process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
  exec(cmd, () => {});
}

function loadTls() {
  const keyFile = path.join(CERT_DIR, 'key.pem');
  const certFile = path.join(CERT_DIR, 'cert.pem');
  if (!fs.existsSync(keyFile) || !fs.existsSync(certFile)) {
    console.error('Sertifika yok. Önce şunu çalıştır:  npm run cert');
    process.exit(1);
  }
  return { key: fs.readFileSync(keyFile), cert: fs.readFileSync(certFile) };
}

async function main() {
  const game = createGameServer({ tls: wantHttps ? loadTls() : null });
  for (let tries = 0; ; tries++) {
    try {
      await game.listen(port);
      break;
    } catch (e) {
      if (e.code === 'EADDRINUSE' && tries < 10) {
        port += 2; // the local listener takes port + 1
        continue;
      }
      throw e;
    }
  }
  const lan = lanAddresses();
  const scheme = wantHttps ? 'https' : 'http';
  // The TV always uses the plain local listener: no certificate warning on this computer.
  const tvUrl = `http://localhost:${game.localPort}/tv`;
  const line = '='.repeat(60);
  console.log(line);
  console.log('  KURUMSAL KAOS çalışıyor!');
  console.log(line);
  console.log(`  TV / bilgisayar ekranı : ${tvUrl}`);
  if (lan.length) {
    console.log(`  Telefonlar için adres  : ${scheme}://${lan[0].address}:${game.phonePort}`);
    lan.slice(1, 3).forEach((a) => console.log(`  (olmazsa bunu dene)     : ${scheme}://${a.address}:${game.phonePort}`));
  } else {
    console.log('  Uyarı: Wi-Fi ağı bulunamadı. Bilgisayar ve telefonlar aynı ağda olmalı.');
  }
  if (wantHttps) console.log('  HTTPS açık: telefon ilk girişte "güvenli değil" der, "Devam et" de.');
  console.log('');
  console.log('  Windows "erişime izin ver" diye sorarsa "İzin ver" de.');
  console.log('  Oyunu kapatmak için bu pencereyi kapat.');
  console.log(line);
  if (shouldOpen) openBrowser(tvUrl);

  const stop = () => game.close().then(() => process.exit(0));
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

main().catch((e) => {
  console.error('Sunucu başlatılamadı:', e.message);
  process.exitCode = 1;
});
