/*
 * Projet : Solfège Sax  ·  Version : 2.0.0  ·  Date : 17/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.5 (Anthropic)
 *
 * Module : théorie musicale (noms des notes, hauteurs, durées, lecture des morceaux).
 * Une note est repérée par son « pas » sur la portée : pas = octave × 7 + rang (do = 0 … si = 6).
 * Exemple : do4 (do grave du sax, sous la portée) = pas 28 ; mi4 (1re ligne) = pas 30.
 */

/* ===== SECTION : Constantes musicales ===== */

const NOMS = ['Do', 'Ré', 'Mi', 'Fa', 'Sol', 'La', 'Si'];
const NOMS_SAISIE = ['do', 're', 'mi', 'fa', 'sol', 'la', 'si'];
// Demi-tons depuis le do pour chaque note naturelle
const DEMI_TONS = [0, 2, 4, 5, 7, 9, 11];
// Le sax alto (en mi♭) sonne 9 demi-tons plus bas que la note écrite
const DECALAGE_ALTO = 9;
// Plage des leçons (do4 → si5) et du compositeur (si3 → do6)
const PAS_MIN = 28, PAS_MAX = 41;
const PAS_SABLE_MIN = 27, PAS_SABLE_MAX = 42;
const SYMBOLE_ALT = { '1': '♯', '-1': '♭', '0': '' };

// Durées en croches (1 croche = ½ temps), avec leur nom et leur valeur en temps
const DUREES = [
  { d: 1, nom: 'croche', temps: '½ temps', silence: 'demi-soupir' },
  { d: 2, nom: 'noire', temps: '1 temps', silence: 'soupir' },
  { d: 3, nom: 'noire pointée', temps: '1 temps ½', silence: 'soupir pointé' },
  { d: 4, nom: 'blanche', temps: '2 temps', silence: 'demi-pause' },
  { d: 6, nom: 'blanche pointée', temps: '3 temps', silence: 'demi-pause pointée' },
  { d: 8, nom: 'ronde', temps: '4 temps', silence: 'pause' }
];
const CODES_DUREE = { c: 1, n: 2, np: 3, b: 4, bp: 6, r: 8 };

/* ===== SECTION : Hauteurs ===== */

// Numéro MIDI d’une note écrite (pas + altération).
function midiDuPas(p, a) {
  const oct = Math.floor(p / 7), rang = ((p % 7) + 7) % 7;
  return 12 * (oct + 1) + DEMI_TONS[rang] + (a || 0);
}

// Note écrite la plus proche d’un numéro MIDI (avec dièse si besoin).
function noteDuMidi(m) {
  const oct = Math.floor(m / 12) - 1, dt = ((m % 12) + 12) % 12;
  let rang = DEMI_TONS.indexOf(dt), a = 0;
  if (rang < 0) { rang = DEMI_TONS.indexOf(dt - 1); a = 1; }
  return { p: oct * 7 + rang, a: a };
}

// Fréquence (Hz) d’un numéro MIDI.
function frequence(m) { return 440 * Math.pow(2, (m - 69) / 12); }

// Nom court d’une note : « Sol », « Fa♯ ».
function nomNote(p, a) {
  return NOMS[((p % 7) + 7) % 7] + (SYMBOLE_ALT[String(a || 0)] || '');
}

// Nom avec repère d’octave pour l’élève : « Ré » (bas de la portée) ou « Ré aigu ».
function nomRepere(p, a) {
  let s = nomNote(p, a);
  if (p >= 35 && p <= 41) s += ' aigu';
  else if (p >= 42) s += ' suraigu';
  else if (p < 28) s += ' grave';
  return s;
}

// Lit un nom saisi dans le contenu (« sol4 », « fa#4 », « sib4 ») → {p, a}.
function lireNote(t) {
  const m = /^(do|re|ré|mi|fa|sol|la|si)(#|b)?(\d)$/.exec(String(t).trim().toLowerCase());
  if (!m) throw new Error('Note inconnue : ' + t);
  const rang = NOMS_SAISIE.indexOf(m[1].replace('ré', 're'));
  return { p: Number(m[3]) * 7 + rang, a: m[2] === '#' ? 1 : (m[2] === 'b' ? -1 : 0) };
}

// Indique si la note est posée sur une ligne de la portée (lignes = pas pairs de 30 à 38).
function surLigne(p) { return p % 2 === 0; }

/* ===== SECTION : Durées ===== */

// Informations sur une durée (en croches).
function infoDuree(d) { return DUREES.find(x => x.d === d) || DUREES[1]; }

// Durée en secondes d’un nombre de croches au tempo donné (noires par minute).
function secondes(croches, tempo) { return croches * 30 / tempo; }

/* ===== SECTION : Lecture des morceaux ===== */

// Transforme le texte d’un morceau (« do4/n mi4/b | s/n ») en événements {debut, d, notes:[{p,a}]}.
function lireMelodie(texte) {
  const evenements = [];
  let debut = 0;
  texte.split(/\s+/).forEach(jeton => {
    if (!jeton || jeton === '|') return;
    const [hauteur, code] = jeton.split('/');
    const d = CODES_DUREE[code];
    if (!d) throw new Error('Durée inconnue : ' + jeton);
    const notes = hauteur === 's' ? [] : hauteur.split('+').map(lireNote);
    evenements.push({ debut: debut, d: d, notes: notes });
    debut += d;
  });
  return evenements;
}

// Prépare un morceau du contenu en partition jouable et affichable.
function partitionDuMorceau(m) {
  const evenements = lireMelodie(m.notes);
  const fin = evenements.length ? evenements[evenements.length - 1].debut + evenements[evenements.length - 1].d : 0;
  return { titre: m.titre, tempo: m.tempo, temps: m.temps, evenements: evenements, fin: fin };
}

// Vérifie qu’un morceau a des mesures complètes ; renvoie la liste des mesures fausses (outil de contrôle).
function mesuresFausses(m) {
  const lg = m.temps * 2, erreurs = [];
  m.notes.split('|').forEach((mesure, i) => {
    const total = mesure.trim().split(/\s+/).filter(Boolean).reduce((s, j) => s + (CODES_DUREE[j.split('/')[1]] || 0), 0);
    if (total !== lg) erreurs.push(i + 1);
  });
  return erreurs;
}
