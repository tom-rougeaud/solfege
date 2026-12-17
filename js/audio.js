/*
 * Projet : Solfax  ·  Version : 2.1.0  ·  Date : 17/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.5 (Anthropic)
 *
 * Module : sons (vrais instruments échantillonnés, synthèse de secours, métronome, sons du jeu).
 * Saxophone : vrais enregistrements de MTG (Freesound, CC BY 3.0), une note par demi-ton, justesse corrigée.
 * Piano et guitare : banque FluidR3_GM (CC BY 3.0). Fichiers dans sons/*.js, chargés à la demande.
 * Notes courtes (croches, noires) : le son est coupé avec un fondu rapide, comme un coup de langue.
 */

/* ===== SECTION : Instruments ===== */

const INSTRUMENTS = {
  saxophone: { nom: 'Saxophone alto (vrai)', fichier: 'sons/saxophone.js', relache: 0.07, boucle: [1.0, 2.7] },
  piano: { nom: 'Piano', fichier: 'sons/piano.js', relache: 0.3 },
  guitare: { nom: 'Guitare classique', fichier: 'sons/guitare.js', relache: 0.25 },
  synthe: { nom: 'Son doux (synthèse)', fichier: null, relache: 0.15 }
};

let ctxAudio = null, sortieAudio = null;
// Tampons décodés : instrument → Map(numéro MIDI du son réel → AudioBuffer)
const tamponsAudio = {};
const chargementsAudio = {};
const justesseAudio = {};
// Sons importés par l’élève (gardés en mémoire seulement) : instrument → {tampon, midiRef}
const sonsImportes = {};

/* ===== SECTION : Contexte audio ===== */

// Crée (ou réveille) le contexte audio ; doit être appelé après un geste de l’élève.
function assurerAudio() {
  if (!ctxAudio) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctxAudio = new C({ latencyHint: 'interactive' });
    // Compresseur : évite la saturation quand plusieurs notes sonnent ensemble (accords)
    const comp = ctxAudio.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    sortieAudio = ctxAudio.createGain();
    sortieAudio.gain.value = reglages.volume;
    sortieAudio.connect(comp); comp.connect(ctxAudio.destination);
  }
  if (ctxAudio.state === 'suspended') ctxAudio.resume().catch(() => {});
  return ctxAudio;
}

// Change le volume général.
function changerVolume(v) { if (sortieAudio) sortieAudio.gain.value = v; }

/* ===== SECTION : Chargement des échantillons ===== */

// Charge un script de sons (fonctionne aussi en ouvrant le fichier directement, sans serveur).
function chargerScript(src) {
  return new Promise((ok, ko) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => ko(new Error('Sons introuvables'));
    document.head.appendChild(s);
  });
}

// Transforme un texte base64 en tableau d’octets.
function base64VersOctets(b64) {
  const bin = atob(b64), n = bin.length, t = new Uint8Array(n);
  for (let i = 0; i < n; i++) t[i] = bin.charCodeAt(i);
  return t.buffer;
}

// Décode un MP3 (compatible avec les anciens Safari qui n’acceptent que les fonctions de rappel).
function decoder(octets) {
  return new Promise((ok, ko) => {
    const r = ctxAudio.decodeAudioData(octets, ok, ko);
    if (r && r.then) r.then(ok, ko);
  });
}

// Charge et décode les échantillons d’un instrument (une seule fois).
function chargerInstrument(nom) {
  const ins = INSTRUMENTS[nom];
  if (!ins || !ins.fichier) return Promise.resolve();
  if (tamponsAudio[nom]) return Promise.resolve();
  if (chargementsAudio[nom]) return chargementsAudio[nom];
  if (!assurerAudio()) return Promise.resolve();
  chargementsAudio[nom] = (async () => {
    if (!(window.SONS && window.SONS[nom])) await chargerScript(ins.fichier);
    const brut = window.SONS[nom], carte = new Map();
    // Écart de justesse mesuré sur chaque enregistrement (demi-tons), corrigé à la lecture
    justesseAudio[nom] = (window.SONS_JUSTESSE && window.SONS_JUSTESSE[nom]) || {};
    await Promise.all(Object.keys(brut).map(async k => {
      try { carte.set(Number(k), await decoder(base64VersOctets(brut[k]))); } catch (e) { /* échantillon ignoré */ }
    }));
    if (carte.size) tamponsAudio[nom] = carte;
  })().catch(() => { delete chargementsAudio[nom]; });
  return chargementsAudio[nom];
}

/* ===== SECTION : Jouer une note ===== */

// Hauteur réellement entendue : transposée pour le sax alto si le réglage est actif.
function midiEntendu(midiEcrit) { return reglages.transposer ? midiEcrit - DECALAGE_ALTO : midiEcrit; }

// Joue une note écrite (numéro MIDI) pendant « duree » secondes, à l’instant « quand ».
// Renvoie une poignée {arreter()} pour couper le son (pause du lecteur).
function jouerNote(midiEcrit, duree, quand, options) {
  const c = assurerAudio();
  if (!c) return { arreter() {} };
  options = options || {};
  const nom = options.instrument || reglages.instrument;
  const t0 = Math.max(quand || c.currentTime, c.currentTime);
  const m = midiEntendu(midiEcrit);
  const vol = options.volume === undefined ? 0.9 : options.volume;
  if (sonsImportes[nom]) return jouerTampon(sonsImportes[nom].tampon, m - sonsImportes[nom].midiRef, duree, t0, vol, INSTRUMENTS[nom], false);
  const carte = tamponsAudio[nom];
  if (carte) {
    let proche = null, ecart = 99;
    carte.forEach((_, k) => { if (Math.abs(k - m) < Math.abs(ecart)) { ecart = m - k; proche = k; } });
    const corr = (justesseAudio[nom] && justesseAudio[nom][proche]) || 0;
    return jouerTampon(carte.get(proche), ecart - corr, duree, t0, vol, INSTRUMENTS[nom], nom === 'saxophone');
  }
  if (nom !== 'synthe') chargerInstrument(nom);
  return jouerSynthe(frequence(m), duree, t0, vol);
}

// Joue un échantillon transposé de « demiTons », avec une enveloppe douce ; boucle les notes longues du sax.
function jouerTampon(tampon, demiTons, duree, t0, vol, ins, boucler) {
  const c = ctxAudio;
  const src = c.createBufferSource();
  src.buffer = tampon;
  src.playbackRate.value = Math.pow(2, demiTons / 12);
  const g = c.createGain();
  const relache = ins ? ins.relache : 0.15;
  // Notes longues du sax : on répète le milieu du son pour tenir la note
  if (boucler && ins.boucle && duree > (ins.boucle[1] - 0.2) / src.playbackRate.value) {
    src.loop = true; src.loopStart = ins.boucle[0]; src.loopEnd = ins.boucle[1];
  }
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
  g.gain.setValueAtTime(vol, t0 + Math.max(0.01, duree));
  g.gain.exponentialRampToValueAtTime(0.0008, t0 + duree + relache);
  src.connect(g); g.connect(sortieAudio);
  src.start(t0);
  src.stop(t0 + duree + relache + 0.05);
  return { arreter() { try { const n = c.currentTime; g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0, n, 0.02); src.stop(n + 0.1); } catch (e) { /* déjà arrêté */ } } };
}

// Son de secours (synthèse douce) tant que les échantillons ne sont pas prêts.
function jouerSynthe(f, duree, t0, vol) {
  const c = ctxAudio;
  const o1 = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), filtre = c.createBiquadFilter();
  o1.type = 'triangle'; o1.frequency.value = f;
  o2.type = 'sine'; o2.frequency.value = f * 2;
  filtre.type = 'lowpass'; filtre.frequency.value = Math.min(4000, f * 6);
  const g2 = c.createGain(); g2.gain.value = 0.25;
  o1.connect(filtre); o2.connect(g2); g2.connect(filtre); filtre.connect(g); g.connect(sortieAudio);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol * 0.5, t0 + 0.02);
  g.gain.setValueAtTime(vol * 0.5, t0 + Math.max(0.03, duree));
  g.gain.exponentialRampToValueAtTime(0.0008, t0 + duree + 0.15);
  o1.start(t0); o2.start(t0); o1.stop(t0 + duree + 0.2); o2.stop(t0 + duree + 0.2);
  return { arreter() { try { g.gain.cancelScheduledValues(c.currentTime); g.gain.setTargetAtTime(0, c.currentTime, 0.02); } catch (e) { /* rien */ } } };
}

// Joue une suite de notes écrites [{p, a}] ou [[{p,a}...]] (accords), une par temps ; renvoie la durée totale.
function jouerSuite(notes, tempo, croches) {
  const c = assurerAudio();
  if (!c) return 0;
  const pas = secondes(croches || 2, tempo || 90);
  const t = c.currentTime + 0.05;
  notes.forEach((n, i) => {
    const groupe = Array.isArray(n) ? n : [n];
    groupe.forEach(x => jouerNote(midiDuPas(x.p, x.a), pas * 0.92, t + i * pas));
  });
  return notes.length * pas;
}

/* ===== SECTION : Métronome et sons du jeu ===== */

// Clic de métronome (plus aigu sur le 1er temps).
function clic(quand, accent) {
  const c = assurerAudio();
  if (!c) return;
  const o = c.createOscillator(), g = c.createGain();
  o.type = 'square'; o.frequency.value = accent ? 1760 : 1175;
  g.gain.setValueAtTime(0.0001, quand);
  g.gain.exponentialRampToValueAtTime(accent ? 0.35 : 0.22, quand + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, quand + 0.05);
  o.connect(g); g.connect(sortieAudio);
  o.start(quand); o.stop(quand + 0.06);
}

// Petite cloche de synthèse pour les sons du jeu.
function cloche(f, t, duree, vol) {
  const c = ctxAudio;
  const o = c.createOscillator(), g = c.createGain();
  o.type = 'sine'; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
  o.connect(g); g.connect(sortieAudio);
  o.start(t); o.stop(t + duree + 0.02);
}

// Son de bonne réponse (deux notes qui montent).
function sonBravo() {
  if (!reglages.sonsJeu || !assurerAudio()) return;
  const t = ctxAudio.currentTime;
  cloche(1046.5, t, 0.18, 0.25); cloche(1568, t + 0.09, 0.3, 0.25);
}

// Son d’erreur (deux notes graves qui descendent).
function sonOups() {
  if (!reglages.sonsJeu || !assurerAudio()) return;
  const c = ctxAudio, t = c.currentTime;
  const o = c.createOscillator(), g = c.createGain();
  o.type = 'triangle';
  o.frequency.setValueAtTime(260, t); o.frequency.linearRampToValueAtTime(180, t + 0.25);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  o.connect(g); g.connect(sortieAudio); o.start(t); o.stop(t + 0.32);
}

// Fanfare de fin de leçon (arpège joyeux).
function sonFanfare() {
  if (!reglages.sonsJeu || !assurerAudio()) return;
  const t = ctxAudio.currentTime;
  [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => cloche(f, t + i * 0.09, 0.45, 0.22));
}

/* ===== SECTION : Sons importés par l’élève ===== */

// Importe un fichier audio pour remplacer un instrument (la note jouée dans le fichier est « midiRef », son réel).
async function importerSon(nom, fichier, midiRef) {
  if (!assurerAudio()) throw new Error('Audio indisponible');
  if (!fichier || fichier.size > 8 * 1024 * 1024) throw new Error('Fichier trop gros (8 Mo maximum).');
  const octets = await fichier.arrayBuffer();
  const tampon = await decoder(octets);
  sonsImportes[nom] = { tampon: tampon, midiRef: midiRef };
}

// Retire le son importé d’un instrument.
function retirerSonImporte(nom) { delete sonsImportes[nom]; }
