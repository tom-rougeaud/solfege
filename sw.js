/*
 * Projet : Solfax  ·  Version : 2.1.2  ·  Date : 17/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.5 (Anthropic)
 *
 * Service worker : l’appli s’ouvre hors ligne. Le nom du cache contient la version :
 * une mise à jour crée un nouveau cache et supprime l’ancien (les données de l’élève ne sont pas touchées).
 */

// Nom du cache, à changer à chaque mise à jour publiée
const CACHE = 'solfege-sax-v2.1.2';
// Fichiers indispensables, mis en cache dès l’installation (chemins relatifs pour GitHub Pages)
const FICHIERS = [
  './', './index.html', './prof.html', './manifest.json', './sons/voix/liste.js', './sons/voix/tuto-c1l1.mp3', './sons/voix/tuto-c1l2.mp3', './sons/voix/tuto-c1l3.mp3', './sons/voix/tuto-c2l1.mp3', './sons/voix/tuto-c2l2.mp3', './sons/voix/tuto-c2l3.mp3',
  './js/outils.js', './js/musique.js', './js/portee.js', './js/audio.js', './js/lecteur.js', './js/micro.js',
  './js/exercices.js', './js/parcours.js', './js/modes.js', './js/fiches.js', './js/sable.js', './js/app.js',
  './polices/chewy.woff2', './polices/nunito-700.woff2', './polices/nunito-900.woff2', './polices/musique.woff2',
  './images/icone.svg', './images/logo.svg', './images/icone-192.png', './images/icone-512.png', './images/icone-maskable-512.png',
  './sons/saxophone.js'
];

// Installation : met les fichiers indispensables en cache (les autres sons seront ajoutés à leur première utilisation)
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS))
    // Venant de la version 1 (qui n’a pas de bandeau « mise à jour ») : on active tout de suite
    .then(() => caches.keys()).then((cles) => { if (cles.some((k) => k.startsWith('solfege-sax-v1'))) return self.skipWaiting(); }));
});

// La page demande d’activer la nouvelle version (bouton « Mettre à jour »)
self.addEventListener('message', (e) => { if (e.data === 'activer') self.skipWaiting(); });

// Activation : supprime les caches des anciennes versions
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((cles) => Promise.all(cles.filter((k) => k.startsWith('solfege-sax-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Requêtes : le cache d’abord ; sinon le réseau, et on garde une copie (sons du piano, de la guitare…)
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((rep) => {
    if (rep) return rep;
    return fetch(e.request).then((res) => {
      if (res && res.ok) { const copie = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copie)); }
      return res;
    }).catch(() => caches.match('./index.html'));
  }));
});
