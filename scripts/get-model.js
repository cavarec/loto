'use strict';
// Télécharge et installe le modèle vocal français (petit modèle Vosk, ~40 Mo) dans ./models.
// Usage : npm run model            (téléchargement)
//         npm run model -- --from fichier.zip   (zip déjà téléchargé)
//         npm run model -- --url https://...    (autre modèle, ex. vosk-model-fr-0.22 plus précis)
const fs = require('fs');
const path = require('path');
const https = require('https');
const { spawnSync } = require('child_process');

const DEFAULT_URL = 'https://alphacephei.com/vosk/models/vosk-model-small-fr-0.22.zip';
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const outDir = path.join(__dirname, '..', 'models');
fs.mkdirSync(outDir, { recursive: true });

function download(url, dest, redirects = 5) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects > 0) {
        res.resume(); return resolve(download(new URL(res.headers.location, url).toString(), dest, redirects - 1));
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode + ' sur ' + url)); }
      const total = Number(res.headers['content-length'] || 0);
      let got = 0, lastPct = -1;
      const file = fs.createWriteStream(dest);
      res.on('data', (c) => {
        got += c.length;
        if (total) { const pct = Math.floor(got * 100 / total / 10) * 10; if (pct !== lastPct) { lastPct = pct; process.stdout.write('  ' + pct + ' %\n'); } }
      });
      res.pipe(file);
      file.on('finish', () => file.close(() => resolve()));
      file.on('error', reject);
    }).on('error', reject);
  });
}

function extract(zip, dir) {
  // Windows 10+ fournit bsdtar (lit les .zip) ; sinon on tente unzip.
  let r = spawnSync('tar', ['-xf', zip, '-C', dir], { stdio: 'ignore' });
  if (r.status !== 0) r = spawnSync('unzip', ['-q', '-o', zip, '-d', dir], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error('Extraction impossible : décompressez ' + zip + ' à la main dans ' + dir);
}

(async () => {
  let zip = opt('--from');
  let temp = false;
  if (!zip) {
    const url = opt('--url') || DEFAULT_URL;
    zip = path.join(outDir, 'modele.zip'); temp = true;
    console.log('Téléchargement : ' + url);
    await download(url, zip);
  }
  console.log('Extraction…');
  extract(path.resolve(zip), outDir);
  if (temp) fs.unlinkSync(zip);
  const found = fs.readdirSync(outDir, { withFileTypes: true }).filter((e) => e.isDirectory() && fs.existsSync(path.join(outDir, e.name, 'am')));
  if (!found.length) throw new Error('Aucun modèle Vosk trouvé après extraction (dossier « am » absent).');
  console.log('Modèle installé : ' + found.map((e) => path.join('models', e.name)).join(', '));
})().catch((e) => { console.error('Erreur : ' + e.message); process.exit(1); });
