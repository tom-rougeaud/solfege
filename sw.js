/*
 * Projet : Solfège Sax  ·  Version : 1.1.0  ·  Date : 17/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Haiku 5.5 (Anthropic)
 *
 * Service worker : permet à l’appli de s’ouvrir hors ligne.
 * Le nom du cache contient la version : une mise à jour remplace l’ancien cache.
 */

// Nom du cache, à changer à chaque mise à jour publiée
const CACHE = 'solfege-sax-v1.1.0';
// Fichiers nécessaires hors ligne (chemins relatifs pour un sous-dossier GitHub Pages)
const FICHIERS = ['./', './index.html', './bac-a-sable.js', './manifest.json', './icon.svg'];

// Installation : met les fichiers en cache puis active la nouvelle version tout de suite
self.addEventListener('install', (evenement) => {
  evenement.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FICHIERS)).then(() => self.skipWaiting())
  );
});

// Activation : supprime les anciens caches (autres versions) et prend le contrôle de la page
self.addEventListener('activate', (evenement) => {
  evenement.waitUntil(
    caches.keys()
      .then((clés) => Promise.all(clés.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Requêtes : réponse du cache d’abord, sinon réseau, sinon la page d’accueil en cache
self.addEventListener('fetch', (evenement) => {
  if (evenement.request.method !== 'GET') return;
  evenement.respondWith(
    caches.match(evenement.request).then((reponse) => {
      return reponse || fetch(evenement.request).catch(() => caches.match('./index.html'));
    })
  );
});
