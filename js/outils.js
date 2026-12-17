/*
 * Projet : Solfax  ·  Version : 2.1.1  ·  Date : 17/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.5 (Anthropic)
 *
 * Module : outils communs (stockage protégé, état, messages, progression, export / import).
 */

/* ===== SECTION : Constantes de l’appli ===== */

const APP_NOM = 'solfege-sax';          // identifiant interne (fichiers d’export compatibles)
const APP_TITRE = 'Solfax';
const APP_VERSION = '2.1.1';
// Version prof (prof.html → index.html?prof) : tout est débloqué, données séparées de celles de l’élève
const MODE_PROF = /[?&]prof(\b|=|&|$)/.test(location.search);
// Version du schéma des données : change si la forme des données change
const SCHEMA = 4;
const PREFIXE_CLES = MODE_PROF ? 'solfax-prof-v1-' : 'solfege-sax-v4-';
const CLES = {
  reglages: PREFIXE_CLES + 'reglages',
  progres: PREFIXE_CLES + 'progres',
  compositions: PREFIXE_CLES + 'compositions',
  installation: 'solfege-sax-v4-installation',
  brouillon: PREFIXE_CLES + 'brouillon'
};
// Anciennes clés (version 1.x), lues une seule fois pour reprendre le prénom
const CLE_ANCIENS_REGLAGES = 'solfege-sax-v3-reglages';
// Taille maximale d’un fichier importé (octets)
const IMPORT_MAX = 2 * 1024 * 1024;

/* ===== SECTION : Stockage protégé ===== */

// Repli en mémoire : le stockage peut être bloqué (navigation privée, aperçu).
const memoireSecours = {};

// Lit une valeur JSON ; renvoie « defaut » si rien n’est trouvé ou si le stockage est bloqué.
function lire(cle, defaut) {
  try {
    const brut = window.localStorage.getItem(cle);
    if (brut !== null) return JSON.parse(brut);
  } catch (e) {
    if (cle in memoireSecours) return memoireSecours[cle];
  }
  return cle in memoireSecours ? memoireSecours[cle] : defaut;
}

// Écrit une valeur JSON ; prévient l’élève si la mémoire du navigateur est pleine.
function ecrire(cle, valeur) {
  memoireSecours[cle] = valeur;
  try {
    window.localStorage.setItem(cle, JSON.stringify(valeur));
  } catch (e) {
    if (e && (e.name === 'QuotaExceededError' || e.code === 22)) {
      toast('La mémoire du navigateur est pleine : exporte tes données puis efface de vieux morceaux.', 'erreur');
    }
  }
}

/* ===== SECTION : Petits utilitaires ===== */

// Crée un élément HTML avec une classe et un texte (jamais d’innerHTML avec du texte saisi).
function el(balise, classe, texte) {
  const e = document.createElement(balise);
  if (classe) e.className = classe;
  if (texte !== undefined && texte !== null) e.textContent = texte;
  return e;
}

// Crée un bouton « 3D » de l’appli.
function bouton(texte, classes, action) {
  const b = el('button', 'btn ' + (classes || ''), texte);
  b.type = 'button';
  if (action) b.addEventListener('click', action);
  return b;
}

// Crée un élément SVG avec ses attributs.
function svgEl(balise, attributs) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', balise);
  for (const k in attributs) e.setAttribute(k, attributs[k]);
  return e;
}

// Vide un élément.
function vider(e) { while (e.firstChild) e.removeChild(e.firstChild); }

// Mélange une copie du tableau (Fisher-Yates).
function melanger(t) {
  const c = t.slice();
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [c[i], c[j]] = [c[j], c[i]];
  }
  return c;
}

// Choisit un élément au hasard, en évitant si possible « eviter ».
function auHasard(t, eviter) {
  if (t.length > 1 && eviter !== undefined) {
    const autres = t.filter(x => JSON.stringify(x) !== JSON.stringify(eviter));
    if (autres.length) return autres[Math.floor(Math.random() * autres.length)];
  }
  return t[Math.floor(Math.random() * t.length)];
}

// Petite vibration (téléphones Android), si l’élève l’autorise dans les réglages.
function vibrer(ms) {
  if (!reglages.vibrations) return;
  try { if (navigator.vibrate) navigator.vibrate(ms || 30); } catch (e) { /* non disponible */ }
}

// Date du jour au format AAAA-MM-JJ (heure locale).
function aujourdHui(decalageJours) {
  const d = new Date();
  if (decalageJours) d.setDate(d.getDate() + decalageJours);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

// Affiche un message court en haut de l’écran (annoncé aux lecteurs d’écran).
function toast(texte, type) {
  const zone = document.getElementById('toast');
  if (!zone) return;
  const m = el('div', type || '', texte);
  zone.appendChild(m);
  setTimeout(() => m.remove(), type === 'erreur' ? 5000 : 2600);
}

// Lit un texte avec la synthèse vocale du navigateur (en français), si elle existe.
function parler(texte) {
  try {
    if (!('speechSynthesis' in window)) { toast('La lecture du texte n’est pas disponible ici.'); return; }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(texte);
    u.lang = 'fr-FR';
    u.rate = 0.95;
    speechSynthesis.speak(u);
  } catch (e) { /* synthèse indisponible */ }
}

// Accorde un mot selon le genre choisi : garçon, fille, ou forme inclusive (« prêt(e) »).
function accord(masculin, feminin, inclusif) {
  if (reglages.genre === 'g') return masculin;
  if (reglages.genre === 'f') return feminin;
  return inclusif || masculin + '(e)';
}

/* ===== SECTION : Mots clés en couleur ===== */

// Mots repérés et mis en couleur dans les textes (consignes, tutos, retours)
const MOTS_CLES = ['ligne', 'lignes', 'interligne', 'interlignes', 'portée', 'clé', 'aigu', 'aiguë', 'aigus', 'aiguës', 'grave', 'graves',
  'dièse', 'dièses', 'bémol', 'bémols', 'bécarre', 'noire', 'noires', 'blanche', 'blanches', 'ronde', 'rondes', 'croche', 'croches',
  'pointée', 'point', 'silence', 'silences', 'temps', 'pause', 'demi-pause', 'soupir', 'demi-soupir', 'octave', 'mesure', 'rythme',
  'index', 'majeur', 'annulaire', 'pouce', 'gamme', 'accord', 'tige', 'drapeau', 'métronome', 'repère', 'AIGUË', 'GRAVE', 'ligne,'];
const NOMS_COULEUR = ['Do', 'Ré', 'Mi', 'Fa', 'Sol', 'La', 'Si'];

// Écrit un texte dans un élément en colorant les noms de notes, les mots clés, les nombres et le texte entre [[ ]].
// Un nom de note en début de phrase (« La portée… ») n’est pas coloré : c’est un mot ordinaire.
function colorer(elmt, texte) {
  vider(elmt);
  // Un nom de note seul (bouton « Sol ») est toujours coloré
  const seul = /^\s*(Do|Ré|Mi|Fa|Sol|La|Si)[♯♭]?(\s+aigu)?\s*$/.test(String(texte));
  const morceaux = String(texte).split(/\[\[(.+?)\]\]/);
  morceaux.forEach((m, i) => {
    if (i % 2 === 1) { elmt.appendChild(el('span', 'mot-cle', m)); return; }
    const jetons = m.split(/([^A-Za-zÀ-ÿ♯♭0-9-]+)/);
    let avant = i === 0 ? '' : 'x';
    jetons.forEach((j, k) => {
      if (k % 2 === 1 || !j) { if (j) elmt.appendChild(document.createTextNode(j)); avant += j; return; }
      const debutPhrase = /(^|[.!?…»]\s*)$/.test(avant.trim() === '' ? '' : avant) || avant.trim() === '';
      const suiviAigu = /^\s+$/.test(jetons[k + 1] || '') && /^(aigu|grave|suraigu)$/.test(jetons[k + 2] || '');
      const base = j.replace(/[♯♭]$/, '');
      const rang = NOMS_COULEUR.indexOf(base);
      let span = null;
      if (rang >= 0 && (seul || suiviAigu || !debutPhrase || j !== base)) { span = el('span', 'mot-note', j); span.style.color = COULEURS_NOTES[rang]; }
      else if (MOTS_CLES.includes(j.toLowerCase()) || MOTS_CLES.includes(j)) span = el('span', 'mot-cle', j);
      else if (/^\d+(e|re|er)?$/.test(j)) span = el('span', 'mot-nombre', j);
      elmt.appendChild(span || document.createTextNode(j));
      avant += j;
    });
  });
  return elmt;
}

// Lit un texte avec la voix enregistrée (ElevenLabs) si elle existe, sinon avec la voix du navigateur.
let audioVoix = null;
function lireVoix(cle, texte) {
  const f = window.VOIX_CLIPS && window.VOIX_CLIPS[cle];
  if (f) {
    try {
      if (audioVoix) audioVoix.pause();
      audioVoix = new Audio('sons/voix/' + f);
      audioVoix.play().catch(() => parler(texte));
      return;
    } catch (e) { /* lecture impossible : voix du navigateur */ }
  }
  parler(texte);
}

// Remplace le prénom dans un texte (« Bravo {p} ! »).
function avecPrenom(texte) {
  const p = reglages.prenom ? ' ' + reglages.prenom : '';
  return texte.replace(' {p}', p).replace('{p}', reglages.prenom || '');
}

/* ===== SECTION : Réglages et progression ===== */

const REGLAGES_DEFAUT = {
  version: SCHEMA,
  prenom: '',
  genre: 'a',              // g = garçon, f = fille, a = autre (accords inclusifs)
  main: 'droite',          // droite ou gauche : sens du décalage sous le doigt
  instrument: 'saxophone', // saxophone, piano, guitare, synthe
  transposer: true,        // vrai : on entend le son réel du sax alto (6te majeure plus bas)
  volume: 0.8,             // 0 à 1
  zoom: 1,                 // taille du texte et des portées
  nomsSousNotes: false,    // affiche le nom sous les notes dans le lecteur
  sensibilite: 0.010,      // seuil de volume du micro (plus petit = plus sensible)
  vibrations: true,
  sonsJeu: true,           // petits sons de victoire et d’erreur
  objectifJour: 30,        // XP à gagner chaque jour
  toutDebloquer: false     // vrai : toutes les leçons sont ouvertes (pour l’enseignant(e))
};

const PROGRES_DEFAUT = {
  version: SCHEMA,
  xp: 0,
  lecons: {},              // id → {etoiles, fois}
  serie: { jours: 0, dernier: '' },
  jour: { date: '', xp: 0 },
  records: {},             // clé de défi → meilleur score
  morceaux: {},            // id de morceau → étoiles à l’oreille
  badges: []
};

let reglages = Object.assign({}, REGLAGES_DEFAUT);
let progres = JSON.parse(JSON.stringify(PROGRES_DEFAUT));

// Charge réglages et progression ; reprend le prénom de l’ancienne version si besoin.
function chargerDonnees() {
  reglages = migrerReglages(lire(CLES.reglages, null));
  progres = migrerProgres(lire(CLES.progres, null));
}

// Complète les réglages avec les valeurs par défaut (ancienne version comprise).
function migrerReglages(r) {
  if (!r) {
    const ancien = lire(CLE_ANCIENS_REGLAGES, null);
    r = {};
    if (ancien && typeof ancien.prenom === 'string') r.prenom = ancien.prenom.slice(0, 20);
    if (ancien && (ancien.main === 'gauche' || ancien.main === 'droite')) r.main = ancien.main;
  }
  const res = Object.assign({}, REGLAGES_DEFAUT, nettoyerReglages(r));
  res.version = SCHEMA;
  return res;
}

// Garde seulement les réglages connus, avec des valeurs bornées.
function nettoyerReglages(r) {
  const s = {};
  if (!r || typeof r !== 'object') return s;
  if (typeof r.prenom === 'string') s.prenom = r.prenom.slice(0, 20);
  if (r.main === 'droite' || r.main === 'gauche') s.main = r.main;
  if (['g', 'f', 'a'].includes(r.genre)) s.genre = r.genre;
  if (['saxophone', 'piano', 'guitare', 'synthe'].includes(r.instrument)) s.instrument = r.instrument;
  ['transposer', 'nomsSousNotes', 'vibrations', 'sonsJeu', 'toutDebloquer'].forEach(k => { if (typeof r[k] === 'boolean') s[k] = r[k]; });
  if (typeof r.volume === 'number') s.volume = Math.min(1, Math.max(0, r.volume));
  if (typeof r.zoom === 'number') s.zoom = Math.min(1.4, Math.max(0.85, r.zoom));
  if (typeof r.sensibilite === 'number') s.sensibilite = Math.min(0.08, Math.max(0.002, r.sensibilite));
  if (typeof r.objectifJour === 'number') s.objectifJour = Math.min(200, Math.max(10, Math.round(r.objectifJour)));
  return s;
}

// Complète la progression avec les valeurs par défaut et borne les valeurs.
function migrerProgres(p) {
  const res = JSON.parse(JSON.stringify(PROGRES_DEFAUT));
  if (!p || typeof p !== 'object') return res;
  if (typeof p.xp === 'number' && p.xp >= 0) res.xp = Math.min(1e7, Math.round(p.xp));
  if (p.lecons && typeof p.lecons === 'object') {
    for (const id in p.lecons) {
      const l = p.lecons[id];
      if (/^[a-z0-9]{1,12}$/.test(id) && l && typeof l.etoiles === 'number') {
        res.lecons[id] = { etoiles: Math.min(3, Math.max(0, Math.round(l.etoiles))), fois: Math.min(9999, Math.max(1, Math.round(l.fois || 1))) };
      }
    }
  }
  if (p.serie && typeof p.serie.jours === 'number') res.serie = { jours: Math.max(0, Math.round(p.serie.jours)), dernier: String(p.serie.dernier || '').slice(0, 10) };
  if (p.jour && typeof p.jour.xp === 'number') res.jour = { date: String(p.jour.date || '').slice(0, 10), xp: Math.max(0, Math.round(p.jour.xp)) };
  if (p.records && typeof p.records === 'object') {
    for (const k in p.records) if (/^[a-z0-9-]{1,40}$/.test(k) && typeof p.records[k] === 'number') res.records[k] = Math.max(0, Math.round(p.records[k]));
  }
  if (p.morceaux && typeof p.morceaux === 'object') {
    for (const k in p.morceaux) if (/^[a-z0-9]{1,12}$/.test(k) && typeof p.morceaux[k] === 'number') res.morceaux[k] = Math.min(3, Math.max(0, Math.round(p.morceaux[k])));
  }
  if (Array.isArray(p.badges)) res.badges = p.badges.filter(b => typeof b === 'string' && /^[a-z0-9-]{1,30}$/.test(b)).slice(0, 100);
  return res;
}

function sauverReglages() { ecrire(CLES.reglages, reglages); }
function sauverProgres() { ecrire(CLES.progres, progres); }

// Met à jour la série de jours d’affilée (appelé quand l’élève gagne de l’XP).
function majSerie() {
  const auj = aujourdHui();
  if (progres.serie.dernier === auj) return;
  progres.serie.jours = progres.serie.dernier === aujourdHui(-1) ? progres.serie.jours + 1 : 1;
  progres.serie.dernier = auj;
}

// Ajoute de l’XP (total et objectif du jour), met à jour la série et les badges.
function ajouterXp(n) {
  const auj = aujourdHui();
  if (progres.jour.date !== auj) progres.jour = { date: auj, xp: 0 };
  const avant = progres.jour.xp;
  progres.xp += n;
  progres.jour.xp += n;
  majSerie();
  if (avant < reglages.objectifJour && progres.jour.xp >= reglages.objectifJour) toast(avecPrenom('🎯 Objectif du jour atteint, bravo {p} !'), 'bon');
  verifierBadges();
  sauverProgres();
  afficherPuces();
}

// Série affichée : remise à zéro si l’élève a manqué un jour.
function serieActuelle() {
  const d = progres.serie.dernier;
  return (d === aujourdHui() || d === aujourdHui(-1)) ? progres.serie.jours : 0;
}

// Affiche la série et l’XP dans l’entête.
function afficherPuces() {
  const s = document.getElementById('puce-serie');
  const x = document.getElementById('puce-xp');
  if (s) s.textContent = '🔥 ' + serieActuelle();
  if (x) x.textContent = '⭐ ' + progres.xp;
}

/* ===== SECTION : Badges ===== */

const BADGES = [
  { id: 'premiere', emoji: '🌱', nom: 'Premier pas', test: () => Object.keys(progres.lecons).length >= 1 },
  { id: 'dix-lecons', emoji: '📚', nom: '10 leçons', test: () => Object.keys(progres.lecons).length >= 10 },
  { id: 'serie-3', emoji: '🔥', nom: '3 jours d’affilée', test: () => progres.serie.jours >= 3 },
  { id: 'serie-7', emoji: '🌋', nom: '7 jours d’affilée', test: () => progres.serie.jours >= 7 },
  { id: 'xp-500', emoji: '💎', nom: '500 XP', test: () => progres.xp >= 500 },
  { id: 'parfait', emoji: '👑', nom: 'Leçon parfaite', test: () => Object.values(progres.lecons).some(l => l.etoiles === 3) },
  { id: 'oreille', emoji: '👂', nom: 'Oreille d’or', test: () => Object.keys(progres.morceaux).length >= 3 }
];

// Donne les nouveaux badges mérités et les annonce.
function verifierBadges() {
  BADGES.forEach(b => {
    if (!progres.badges.includes(b.id) && b.test()) {
      progres.badges.push(b.id);
      toast('Nouveau badge : ' + b.emoji + ' ' + b.nom, 'bon');
    }
  });
}

/* ===== SECTION : Export, import, effacement ===== */

// Télécharge toutes les données dans un fichier JSON que l’élève garde lui-même.
function exporterDonnees() {
  const donnees = { app: APP_NOM, version: SCHEMA, date: aujourdHui(), reglages: reglages, progres: progres, compositions: lire(CLES.compositions, []) };
  telechargerJson(donnees, 'solfax-donnees-' + aujourdHui() + '.json');
}

// Propose un fichier JSON au téléchargement.
function telechargerJson(objet, nom) {
  const blob = new Blob([JSON.stringify(objet, null, 1)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = el('a');
  a.href = url; a.download = nom;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// Lit un fichier choisi par l’élève et renvoie son contenu JSON (ou lève une erreur claire).
function lireFichierJson(fichier) {
  return new Promise((ok, ko) => {
    if (!fichier) return ko(new Error('Aucun fichier.'));
    if (fichier.size > IMPORT_MAX) return ko(new Error('Fichier trop gros.'));
    const lecteur = new FileReader();
    lecteur.onload = () => { try { ok(JSON.parse(lecteur.result)); } catch (e) { ko(new Error('Ce fichier n’est pas un fichier de l’appli.')); } };
    lecteur.onerror = () => ko(new Error('Lecture impossible.'));
    lecteur.readAsText(fichier);
  });
}

// Importe un fichier de sauvegarde après vérification (rien n’est écrasé si le fichier est invalide).
async function importerDonnees(fichier) {
  try {
    const d = await lireFichierJson(fichier);
    if (!d || d.app !== APP_NOM || typeof d.version !== 'number' || d.version > SCHEMA) throw new Error('Ce fichier ne vient pas de Solfax (ou d’une version plus récente).');
    const r = migrerReglages(d.reglages || {});
    const p = migrerProgres(d.progres || {});
    const c = Array.isArray(d.compositions) ? d.compositions.map(nettoyerComposition).filter(Boolean).slice(0, 200) : [];
    reglages = r; progres = p;
    sauverReglages(); sauverProgres(); ecrire(CLES.compositions, c);
    appliquerZoom(); afficherPuces();
    toast('Données importées ✔', 'bon');
    return true;
  } catch (e) {
    toast(e.message || 'Import impossible.', 'erreur');
    return false;
  }
}

// Efface toutes les données de l’appli sur cet appareil.
function effacerDonnees() {
  Object.values(CLES).forEach(k => { delete memoireSecours[k]; try { localStorage.removeItem(k); } catch (e) { /* bloqué */ } });
  reglages = Object.assign({}, REGLAGES_DEFAUT);
  progres = JSON.parse(JSON.stringify(PROGRES_DEFAUT));
}

// Vérifie une composition (morceau du compositeur) et la borne ; renvoie null si invalide.
function nettoyerComposition(c) {
  if (!c || typeof c !== 'object' || !Array.isArray(c.notes)) return null;
  const temps = [2, 3, 4].includes(c.temps) ? c.temps : 4;
  const notes = c.notes.filter(n => n && Number.isInteger(n.debut) && n.debut >= 0 && n.debut < 2000 &&
    [1, 2, 3, 4, 6, 8].includes(n.d) && Number.isInteger(n.p) && n.p >= PAS_SABLE_MIN && n.p <= PAS_SABLE_MAX)
    .map(n => ({ debut: n.debut, d: n.d, p: n.p, a: [-1, 0, 1].includes(n.a) ? n.a : 0 })).slice(0, 2000);
  return {
    id: typeof c.id === 'string' ? c.id.slice(0, 20) : 'c' + Date.now(),
    titre: typeof c.titre === 'string' ? c.titre.slice(0, 40) : 'Sans titre',
    temps: temps,
    tempo: typeof c.tempo === 'number' ? Math.min(180, Math.max(40, Math.round(c.tempo))) : 90,
    mesures: Number.isInteger(c.mesures) ? Math.min(64, Math.max(1, c.mesures)) : 2,
    notes: notes,
    date: typeof c.date === 'string' ? c.date.slice(0, 10) : aujourdHui()
  };
}

// Applique la taille du texte choisie.
function appliquerZoom() {
  document.documentElement.style.setProperty('--zoom', reglages.zoom);
}
