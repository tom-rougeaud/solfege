/*
 * Projet : Solfax  ·  Liste des voix enregistrées (ElevenLabs)
 * Auteur : Tom Rougeaud · Licence : CC BY-NC 4.0 · Réalisé avec l’aide de l’IA : Claude Sonnet 5.5 (Anthropic)
 * Clé (ex. « tuto-c1l1 ») → fichier MP3 du dossier sons/voix/. Vide : l’appli utilise la voix du navigateur.
 */
window.VOIX_CLIPS = window.VOIX_CLIPS || {};
// Voix « Romain » (ElevenLabs, modèle rapide) : tutos des 6 premières leçons.
Object.assign(window.VOIX_CLIPS, {
  'tuto-c1l1': 'tuto-c1l1.mp3', 'tuto-c1l2': 'tuto-c1l2.mp3', 'tuto-c1l3': 'tuto-c1l3.mp3',
  'tuto-c2l1': 'tuto-c2l1.mp3', 'tuto-c2l2': 'tuto-c2l2.mp3', 'tuto-c2l3': 'tuto-c2l3.mp3'
});
