'use strict';
// Creates a self-signed certificate for this computer's LAN addresses, so phones can open
// the controller over https. Browsers only allow motion sensors (tilt) on https pages.
// Uses the OpenSSL that ships with Git for Windows; nothing is downloaded.
//
//   node tools/make-cert.js            -> certs/cert.pem, certs/key.pem
//   node tools/make-cert.js --out DIR  -> DIR/cert.pem, DIR/key.pem

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { lanAddresses } = require('../server/hub');

function findOpenSsl() {
  const candidates = [
    'openssl',
    'C:\\Program Files\\Git\\mingw64\\bin\\openssl.exe',
    'C:\\Program Files\\Git\\usr\\bin\\openssl.exe',
    'C:\\Program Files (x86)\\Git\\mingw64\\bin\\openssl.exe',
  ];
  for (const c of candidates) {
    try {
      execFileSync(c, ['version'], { stdio: 'pipe' });
      return c;
    } catch {
      /* try the next one */
    }
  }
  return null;
}

function makeCert(outDir) {
  const openssl = findOpenSsl();
  if (!openssl) throw new Error('OpenSSL bulunamadı. Git for Windows kuruluysa onunla gelir.');
  fs.mkdirSync(outDir, { recursive: true });
  const ips = [...new Set(['127.0.0.1', ...lanAddresses().map((a) => a.address)])];
  const san = ['DNS:localhost', ...ips.map((ip) => `IP:${ip}`)].join(',');
  // A tiny config file keeps this independent of where OpenSSL looks for its default one.
  const cnf = path.join(os.tmpdir(), `brawler-openssl-${process.pid}.cnf`);
  fs.writeFileSync(
    cnf,
    [
      '[req]',
      'distinguished_name = dn',
      'x509_extensions = v3',
      'prompt = no',
      '[dn]',
      'CN = Parti Brawler (yerel)',
      '[v3]',
      `subjectAltName = ${san}`,
      'basicConstraints = critical, CA:FALSE',
      'keyUsage = critical, digitalSignature, keyEncipherment',
      'extendedKeyUsage = serverAuth',
      '',
    ].join('\n')
  );
  try {
    execFileSync(
      openssl,
      [
        'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-sha256',
        '-days', '825', // iOS refuses longer-lived server certificates
        '-config', cnf,
        '-keyout', path.join(outDir, 'key.pem'),
        '-out', path.join(outDir, 'cert.pem'),
      ],
      { stdio: 'pipe' }
    );
  } finally {
    fs.rmSync(cnf, { force: true });
  }
  return { dir: outDir, ips };
}

module.exports = { makeCert, findOpenSsl };

if (require.main === module) {
  const i = process.argv.indexOf('--out');
  const outDir = i >= 0 ? path.resolve(process.argv[i + 1]) : path.join(__dirname, '..', 'certs');
  try {
    const { dir, ips } = makeCert(outDir);
    console.log(`Sertifika hazır: ${dir}`);
    console.log(`Geçerli adresler: localhost, ${ips.join(', ')}`);
    console.log('Bilgisayarın Wi-Fi adresi değişirse bu komutu tekrar çalıştır.');
  } catch (e) {
    console.error('Sertifika oluşturulamadı:', e.message);
    process.exitCode = 1;
  }
}
