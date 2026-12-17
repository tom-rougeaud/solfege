/*
 * Projet : Solfax  ·  Version : 2.1.0  ·  Date : 17/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.5 (Anthropic)
 *
 * Module : morceaux et lecteur audio, lecture à voix haute (prompteur), jeu « à l’oreille »,
 * sax libre (accordeur), page des repères.
 */

/* ===== SECTION : Liste des morceaux ===== */

// Affiche la bibliothèque de morceaux, du plus facile au plus difficile.
function afficherMorceaux() {
  const c = document.getElementById('liste-morceaux');
  vider(c);
  c.appendChild(el('h2', '', 'MORCEAUX 🎵'));
  c.appendChild(el('p', '', 'Écoute, suis la partition, joue avec ton sax ou retrouve la mélodie à l’oreille.'));
  const couleurs = [null, ['#58cc02', '#58a700'], ['#1cb0f6', '#1899d6'], ['#ce82ff', '#a568cc'], ['#ff9600', '#cd7900']];
  CONTENU.morceaux.slice().sort((a, b) => a.niveau - b.niveau).forEach(m => {
    const carte = el('div', 'carte morceau');
    carte.tabIndex = 0; carte.setAttribute('role', 'button');
    carte.style.setProperty('--c', couleurs[m.niveau][0]); carte.style.setProperty('--cf', couleurs[m.niveau][1]);
    carte.appendChild(el('span', 'rond', '🎵'));
    const t = el('div');
    t.appendChild(el('b', '', m.titre));
    t.appendChild(el('small', '', m.origine + ' · niveau ' + '●'.repeat(m.niveau) + '○'.repeat(4 - m.niveau)));
    carte.appendChild(t);
    carte.appendChild(etoilesHtml(progres.morceaux[m.id] || 0));
    const ouvrir = () => ouvrirLecteur(partitionDuMorceau(m), { type: 'morceau', id: m.id });
    carte.addEventListener('click', ouvrir);
    carte.addEventListener('keydown', e => { if (e.key === 'Enter') ouvrir(); });
    c.appendChild(carte);
  });
  const mes = lire(CLES.compositions, []);
  if (mes.length) {
    c.appendChild(el('h3', '', 'Mes compositions'));
    mes.forEach(comp => {
      const carte = el('div', 'carte morceau');
      carte.tabIndex = 0; carte.setAttribute('role', 'button');
      carte.style.setProperty('--c', 'var(--jaune)'); carte.style.setProperty('--cf', 'var(--jaune-f)');
      carte.appendChild(el('span', 'rond', '🎹'));
      const t = el('div'); t.appendChild(el('b', '', comp.titre)); t.appendChild(el('small', '', comp.notes.length + ' notes · ' + comp.date));
      carte.appendChild(t);
      carte.addEventListener('click', () => ouvrirLecteur(partitionDeComposition(comp), { type: 'composition', id: comp.id }));
      c.appendChild(carte);
    });
  }
}

/* ===== SECTION : Lecteur audio ===== */

const lecture = { partition: null, source: null, rendu: null, tempo: 90, lecteur: null, suivi: null };

// Ouvre le lecteur sur une partition.
function ouvrirLecteur(partition, source) {
  if (lecture.lecteur) lecture.lecteur.arreter(true);
  arreterSuiviSax();
  lecture.partition = partition;
  lecture.source = source;
  lecture.tempo = partition.tempo || 90;
  montrerVue('lecteur');
  document.getElementById('lecteur-titre').textContent = partition.titre;
  const nbNotes = partition.evenements.filter(e => e.notes.length).length;
  document.getElementById('lecteur-info').textContent = nbNotes + ' notes · ' + partition.temps + '/4 · ' + (reglages.transposer ? 'son réel du sax alto' : 'son écrit (en ut)');
  document.getElementById('lect-tempo').value = lecture.tempo;
  document.getElementById('lect-tempo-val').textContent = lecture.tempo;
  document.getElementById('lect-oreille').classList.toggle('masque', source.type !== 'morceau');
  remplirInstruments(document.getElementById('lect-instrument'));
  dessinerLecteur();
  lecture.lecteur.pos = 0;
  majBoutonJouer(false);
  chargerInstrument(reglages.instrument);
}

// Dessine la partition du lecteur.
function dessinerLecteur() {
  const boite = document.getElementById('lecteur-portee');
  vider(boite);
  const svg = svgEl('svg', { class: 'portee', role: 'img', 'aria-label': 'Partition de ' + lecture.partition.titre });
  boite.appendChild(svg);
  lecture.rendu = dessinerPartition(svg, lecture.partition, { noms: reglages.nomsSousNotes, largeurCroche: 30, echelle: reglages.zoom });
  lecture.svg = svg;
  curseurLecture(svg).setAttribute('x', lecture.rendu.mp.xCase(0));
  // Toucher la partition : la lecture repart de là
  svg.addEventListener('click', (e) => {
    const pt = pointDansSvg(svg, e.clientX, e.clientY);
    const c = lecture.rendu.mp.caseDuX(pt.x);
    if (c >= 0) lecture.lecteur.allerA(c);
  });
}

// Met à jour le bouton Jouer / Pause.
function majBoutonJouer(enLecture) {
  const b = document.getElementById('lect-jouer');
  b.textContent = enLecture ? '⏸ Pause' : '▶ Jouer';
  b.classList.toggle('orange', enLecture);
}

// Garde le curseur visible : la partition défile toute seule (effet prompteur).
function suivreCurseur(boite, x, echelle) {
  const xEcran = x * echelle;
  const cible = xEcran - boite.clientWidth * 0.35;
  if (Math.abs(boite.scrollLeft - cible) > boite.clientWidth * 0.25) boite.scrollLeft = Math.max(0, cible);
}

// Branche les commandes du lecteur (une seule fois au démarrage).
function initLecteur() {
  lecture.lecteur = new Lecteur({
    partition: () => lecture.partition,
    tempo: () => lecture.tempo,
    surEtat: majBoutonJouer,
    surPosition: (p) => {
      if (!lecture.rendu) return;
      const x = lecture.rendu.mp.xCase(Math.min(p, lecture.partition.fin));
      curseurLecture(lecture.svg).setAttribute('x', x);
      suivreCurseur(document.getElementById('lecteur-portee'), x, reglages.zoom);
      const pct = lecture.partition.fin ? Math.min(100, 100 * p / lecture.partition.fin) : 0;
      const barre = document.getElementById('lecteur-progres');
      barre.firstElementChild.style.width = pct + '%';
      barre.setAttribute('aria-valuenow', Math.round(pct));
    },
    surEvenement: (i) => { if (lecture.rendu) lecture.rendu.groupes.forEach((g, k) => g.classList.toggle('joue', k === i)); }
  });
  document.getElementById('lect-jouer').addEventListener('click', () => { arreterSuiviSax(); lecture.lecteur.basculer(); });
  document.getElementById('lect-stop').addEventListener('click', () => lecture.lecteur.rembobiner());
  basculeur('lect-boucle', (v) => { lecture.lecteur.boucle = v; });
  basculeur('lect-metro', (v) => { lecture.lecteur.metronome = v; });
  basculeur('lect-noms', (v) => { reglages.nomsSousNotes = v; sauverReglages(); dessinerLecteur(); }, () => reglages.nomsSousNotes);
  const tempo = document.getElementById('lect-tempo');
  tempo.addEventListener('input', () => { lecture.tempo = Number(tempo.value); document.getElementById('lect-tempo-val').textContent = tempo.value; lecture.lecteur.tempoChange(); });
  document.getElementById('lect-instrument').addEventListener('change', (e) => changerInstrument(e.target.value));
  const barre = document.getElementById('lecteur-progres');
  barre.addEventListener('click', (e) => {
    const r = barre.getBoundingClientRect();
    lecture.lecteur.allerA(Math.round(lecture.partition.fin * (e.clientX - r.left) / r.width));
  });
  barre.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') lecture.lecteur.allerA(lecture.lecteur.position() + 2);
    if (e.key === 'ArrowLeft') lecture.lecteur.allerA(lecture.lecteur.position() - 2);
  });
  document.getElementById('lect-oreille').addEventListener('click', () => { lecture.lecteur.arreter(true); ouvrirOreille(lecture.source.id); });
  document.getElementById('lect-composer').addEventListener('click', () => { lecture.lecteur.arreter(true); chargerDansSable(lecture.partition); });
  document.getElementById('lect-sax').addEventListener('click', basculerSuiviSax);
}

// Bouton à deux états (aria-pressed) ; « initial » donne l’état de départ.
function basculeur(id, surChange, initial) {
  const b = document.getElementById(id);
  if (initial) b.setAttribute('aria-pressed', initial() ? 'true' : 'false');
  b.addEventListener('click', () => {
    const v = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', v ? 'true' : 'false');
    surChange(v);
  });
}

// Remplit une liste déroulante des instruments.
function remplirInstruments(select) {
  vider(select);
  Object.keys(INSTRUMENTS).forEach(k => {
    const o = el('option', '', INSTRUMENTS[k].nom + (sonsImportes[k] ? ' (ton son)' : ''));
    o.value = k; if (k === reglages.instrument) o.selected = true;
    select.appendChild(o);
  });
}

// Change d’instrument (et le charge tout de suite).
function changerInstrument(nom) {
  reglages.instrument = nom; sauverReglages();
  assurerAudio();
  chargerInstrument(nom).then(() => jouerNote(midiDuPas(32), 2));
}

/* ===== SECTION : Jouer avec son sax (suivi note à note) ===== */

// Mode « je joue avec mon sax » : la partition attend que l’élève joue chaque note.
function basculerSuiviSax() {
  if (lecture.suivi) { arreterSuiviSax(); return; }
  lecture.lecteur.arreter(true);
  const notes = lecture.partition.evenements.map((e, i) => ({ e: e, i: i })).filter(x => x.e.notes.length);
  if (!notes.length) return;
  const boite = document.getElementById('lect-suivi');
  vider(boite); boite.classList.remove('masque');
  const titre = el('p', 'grande-note', '…');
  const aff = creerAccordeur(boite);
  boite.insertBefore(titre, boite.firstChild);
  lecture.suivi = { notes: notes, k: 0, tenue: 0, debut: Date.now() };
  document.getElementById('lect-sax').textContent = '⏹ Arrêter';
  const montrer = () => {
    const s = lecture.suivi;
    const n = s.notes[s.k].e.notes[0];
    colorer(titre, 'Joue : ' + nomRepere(n.p, n.a) + ' (' + (s.k + 1) + '/' + s.notes.length + ')');
    aff.viser(midiDuPas(n.p, n.a));
    lecture.rendu.groupes.forEach((g, j) => g.classList.toggle('joue', j === s.notes[s.k].i));
    const x = lecture.rendu.mp.xNote(s.notes[s.k].e.debut);
    curseurLecture(lecture.svg).setAttribute('x', x - 10);
    suivreCurseur(document.getElementById('lecteur-portee'), x, reglages.zoom);
  };
  montrer();
  demarrerMicro((info) => {
    const s = lecture.suivi;
    if (!s) return;
    aff.maj(info);
    const n = s.notes[s.k].e.notes[0];
    if (info.stable && info.midiEcrit === midiDuPas(n.p, n.a)) {
      if (++s.tenue >= 2) {
        s.tenue = 0;
        const g = lecture.rendu.groupes[s.notes[s.k].i];
        g.querySelectorAll('.glyphe').forEach(x => x.setAttribute('fill', '#58a700'));
        s.k++;
        if (s.k >= s.notes.length) {
          const sec = Math.round((Date.now() - s.debut) / 1000);
          arreterSuiviSax();
          sonFanfare(); confettis(); ajouterXp(10);
          toast(avecPrenom('🎉 Morceau joué en entier {p} ! (' + sec + ' s)'), 'bon');
          dessinerLecteur();
          return;
        }
        montrer();
      }
    } else if (info.stable) s.tenue = 0;
  }).catch(err => { toast('Micro indisponible : ' + (err.message || 'autorise le micro'), 'erreur'); arreterSuiviSax(); });
}

// Arrête le suivi au sax.
function arreterSuiviSax() {
  if (!lecture.suivi) return;
  lecture.suivi = null;
  arreterMicro();
  const b = document.getElementById('lect-suivi'); b.classList.add('masque'); vider(b);
  document.getElementById('lect-sax').textContent = '🎷 Je joue avec mon sax';
}

/* ===== SECTION : Lecture à voix haute (prompteur parlé) ===== */

const voix = { mode: 'rythme', tempo: 50, notes: 'connues', actif: false, suite: [], k: 0, erreurs: 0, ecoute: null, minuterie: null, rendu: null, etat: [] };
const LONGUEUR_LECTURE = 24;

// Affiche la page de lecture à voix haute.
function afficherVoix() {
  arreterVoix();
  const c = document.getElementById('voix-contenu');
  vider(c);
  c.appendChild(el('h2', '', 'LECTURE À VOIX HAUTE 🗣️'));
  c.appendChild(el('p', '', 'Lis chaque note à voix haute : « Sol », « La »… Je reconnais les noms de notes et j’ignore le reste (les autres mots, les bruits).'));
  const r = el('div', 'carte');
  const l1 = el('div', 'ligne'); l1.appendChild(el('b', '', 'Mode :'));
  [['rythme', '🐢 À mon rythme'], ['prompteur', '🎬 Prompteur']].forEach(([v, t]) => {
    const b = bouton(t, 'blanc petit', () => { voix.mode = v; afficherVoix(); });
    b.setAttribute('aria-pressed', voix.mode === v ? 'true' : 'false'); l1.appendChild(b);
  });
  const l2 = el('div', 'ligne'); l2.appendChild(el('b', '', 'Notes :'));
  [['connues', 'Celles que je connais'], ['toutes', 'Toute la portée']].forEach(([v, t]) => {
    const b = bouton(t, 'blanc petit', () => { voix.notes = v; afficherVoix(); });
    b.setAttribute('aria-pressed', voix.notes === v ? 'true' : 'false'); l2.appendChild(b);
  });
  r.appendChild(l1); r.appendChild(l2);
  if (voix.mode === 'prompteur') {
    const l3 = el('label', 'ligne');
    l3.appendChild(el('b', '', 'Vitesse : '));
    const s = el('input'); s.type = 'range'; s.min = 30; s.max = 100; s.step = 5; s.value = voix.tempo; s.setAttribute('aria-label', 'Notes par minute');
    const v = el('b', '', voix.tempo + ' notes/min');
    s.addEventListener('input', () => { voix.tempo = Number(s.value); v.textContent = s.value + ' notes/min'; });
    l3.appendChild(s); l3.appendChild(v); r.appendChild(l3);
  }
  c.appendChild(r);
  const boite = el('div', 'defile'); boite.id = 'voix-defile'; c.appendChild(boite);
  const entendu = el('p', 'grande-note', '🎤'); entendu.id = 'voix-entendu'; c.appendChild(entendu);
  const etat = el('p', 'entendu', voixDisponible() ? 'Appuie sur « Commencer » et autorise le micro.' : 'Ton navigateur ne reconnaît pas la voix : réponds avec les boutons (Chrome ou Edge conseillés).');
  etat.id = 'voix-etat'; c.appendChild(etat);
  const l = el('div', 'ligne centre');
  const go = bouton('▶ Commencer', 'geant', () => (voix.actif ? arreterVoix(true) : demarrerVoix()));
  go.id = 'voix-go'; l.appendChild(go);
  c.appendChild(l);
  const secours = el('div', ''); secours.id = 'voix-boutons'; c.appendChild(secours);
  preparerSuiteVoix();
}

// Tire une suite de notes et la dessine.
function preparerSuiteVoix() {
  const toutes = ['do4', 're4', 'mi4', 'fa4', 'sol4', 'la4', 'si4', 'do5', 're5', 'mi5', 'fa5', 'sol5', 'la5', 'si5'];
  const pool = (voix.notes === 'toutes' ? toutes : notesConnues()).map(lireNote);
  voix.suite = [];
  for (let i = 0; i < LONGUEUR_LECTURE; i++) voix.suite.push(auHasard(pool, voix.suite[i - 1]));
  voix.etat = voix.suite.map(() => 0);
  voix.k = 0; voix.erreurs = 0;
  dessinerVoix();
}

// Dessine la ligne de lecture ; colore les notes lues (vert), manquées (rouge) et la note en cours (bleu).
function dessinerVoix() {
  const boite = document.getElementById('voix-defile');
  if (!boite) return;
  vider(boite);
  const svg = svgEl('svg', { class: 'portee', role: 'img', 'aria-label': 'Notes à lire' });
  boite.appendChild(svg);
  const part = { temps: 4, evenements: voix.suite.map((n, i) => ({ debut: i * 2, d: 2, notes: [n] })), fin: voix.suite.length * 2 };
  const couleurs = { 0: undefined, 1: '#58a700', 2: '#ea2b2b' };
  voix.rendu = dessinerPartition(svg, part, { largeurCroche: 30, echelle: reglages.zoom * 1.15, couleur: (i) => i === voix.k && voix.actif ? '#1899d6' : couleurs[voix.etat[i]] });
  voix.svg = svg;
  if (voix.actif) {
    const x = voix.rendu.mp.xNote(voix.k * 2);
    const fl = svgEl('text', { x: x, y: 82, class: 'nom', fill: '#1899d6' }); fl.textContent = '▼'; svg.appendChild(fl);
    suivreCurseur(boite, x, reglages.zoom * 1.15);
  }
}

// Démarre la lecture (écoute continue + prompteur si choisi).
async function demarrerVoix() {
  assurerAudio();
  preparerSuiteVoix();
  voix.actif = true; voix.debut = Date.now();
  document.getElementById('voix-go').textContent = '⏹ Arrêter';
  const etat = document.getElementById('voix-etat');
  // Boutons de secours, toujours disponibles
  const secours = document.getElementById('voix-boutons');
  vider(secours);
  grilleChoix(secours, NOMS, (i) => recevoirNoteVoix({ rang: i, a: 0 }));
  if (voixDisponible()) {
    voix.ecoute = new EcouteVocale(recevoirNoteVoix, (e) => {
      if (e === 'ecoute') etat.textContent = '🎤 Je t’écoute' + (voix.ecoute && voix.ecoute.local ? ' (sur l’appareil)' : '') + '… Lis la note bleue.';
      if (e === 'parle') etat.textContent = '👂 Je t’entends…';
      if (e === 'relance') etat.textContent = '🎤 Je t’écoute toujours…';
      if (e === 'refus') etat.textContent = 'Micro refusé : utilise les boutons.';
      if (e === 'micro') etat.textContent = 'Le micro est occupé par une autre appli : ferme-la, ou utilise les boutons.';
      if (e === 'reseau') etat.textContent = 'La voix a besoin d’internet ici : utilise les boutons.';
    });
    try { await voix.ecoute.demarrer(); } catch (err) { etat.textContent = err.message; }
  }
  if (voix.mode === 'prompteur') {
    // Prompteur : une note par battement, après un décompte de 3 temps
    const battement = 60000 / voix.tempo;
    voix.debut = Date.now() + 3 * battement;
    etat.textContent = 'Prépare-toi : 3, 2, 1…';
    voix.minuterie = setInterval(() => {
      const k = Math.floor((Date.now() - voix.debut) / battement);
      if (k < 0) return;
      if (k > voix.k) {
        for (let j = voix.k; j < Math.min(k, voix.suite.length); j++) if (!voix.etat[j]) { voix.etat[j] = 2; voix.erreurs++; }
        voix.k = Math.min(k, voix.suite.length);
        if (voix.k >= voix.suite.length) { finirVoix(); return; }
        dessinerVoix();
      }
    }, 50);
  }
  dessinerVoix();
}

// Reçoit un nom de note entendu (ou un bouton) et le compare à la note en cours.
function recevoirNoteVoix(note) {
  if (!voix.actif || voix.k >= voix.suite.length) return;
  const n = voix.suite[voix.k];
  const ent = document.getElementById('voix-entendu');
  ent.textContent = NOMS[note.rang] + (SYMBOLE_ALT[String(note.a || 0)] || '');
  if (note.rang === ((n.p % 7) + 7) % 7) {
    voix.etat[voix.k] = 1;
    ent.style.color = '#58a700';
    voix.k++;
    if (voix.mode === 'prompteur') voix.k = Math.max(voix.k, Math.floor((Date.now() - voix.debut) / (60000 / voix.tempo)) + 0);
    if (voix.k >= voix.suite.length) { finirVoix(); return; }
  } else {
    ent.style.color = '#ea2b2b';
    voix.erreurs++;
    vibrer(40);
  }
  dessinerVoix();
}

// Fin de la lecture : bilan et XP.
function finirVoix() {
  const lues = voix.etat.filter(x => x === 1).length;
  const sec = Math.max(1, Math.round((Date.now() - voix.debut) / 1000));
  arreterVoix(false);
  dessinerVoix();
  const etat = document.getElementById('voix-etat');
  etat.textContent = '🎉 ' + lues + ' notes lues sur ' + voix.suite.length + ' en ' + sec + ' s · ' + voix.erreurs + ' erreur(s) · ' + Math.round(lues * 60 / sec) + ' notes/min';
  if (lues) { sonFanfare(); ajouterXp(Math.ceil(lues / 2)); }
  const k = 'voix-' + voix.mode + '-' + voix.notes;
  if (voix.mode === 'rythme' && lues === voix.suite.length) {
    const npm = Math.round(lues * 60 / sec);
    if (npm > (progres.records[k] || 0)) { progres.records[k] = npm; sauverProgres(); toast('🏅 Record : ' + npm + ' notes/min !', 'bon'); }
  }
}

// Arrête l’écoute et le prompteur.
function arreterVoix(remettre) {
  voix.actif = false;
  clearInterval(voix.minuterie);
  if (voix.ecoute) { voix.ecoute.arreter(); voix.ecoute = null; }
  const go = document.getElementById('voix-go');
  if (go) go.textContent = '▶ Recommencer';
  const s = document.getElementById('voix-boutons');
  if (s) vider(s);
  if (remettre) { const e = document.getElementById('voix-etat'); if (e) e.textContent = 'Arrêté. Appuie sur « Recommencer ».'; }
}

/* ===== SECTION : À l’oreille (retrouver une mélodie) ===== */

const oreille = { morceau: null, phrases: [], ph: 0, k: 0, erreurs: 0, fautesIci: 0, expert: false, sax: false };

// Page de choix du morceau à retrouver à l’oreille.
function afficherOreille() {
  arreterMicro();
  const c = document.getElementById('oreille-contenu');
  vider(c);
  c.appendChild(el('h2', '', 'À L’OREILLE 👂'));
  c.appendChild(el('p', '', 'Je joue un petit bout de mélodie. Retrouve les notes dans l’ordre avec les pavés de couleur (ou avec ton sax). Le rythme ne compte pas : seulement les notes.'));
  CONTENU.morceaux.slice().sort((a, b) => a.niveau - b.niveau).forEach(m => {
    const carte = el('div', 'carte morceau');
    carte.tabIndex = 0; carte.setAttribute('role', 'button');
    carte.style.setProperty('--c', '#d6409f'); carte.style.setProperty('--cf', '#a42f79');
    carte.appendChild(el('span', 'rond', '👂'));
    const t = el('div'); t.appendChild(el('b', '', m.titre)); t.appendChild(el('small', '', 'niveau ' + '●'.repeat(m.niveau) + '○'.repeat(4 - m.niveau)));
    carte.appendChild(t);
    carte.appendChild(etoilesHtml(progres.morceaux[m.id] || 0));
    const go = () => ouvrirOreille(m.id);
    carte.addEventListener('click', go);
    carte.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    c.appendChild(carte);
  });
}

// Lance le jeu sur un morceau : découpage en phrases de 2 mesures.
function ouvrirOreille(id) {
  const m = CONTENU.morceaux.find(x => x.id === id);
  if (!m) return;
  montrerVue('oreille');
  const part = partitionDuMorceau(m);
  const lg = part.temps * 2 * 2;
  oreille.morceau = m; oreille.partition = part; oreille.phrases = [];
  for (let debut = 0; debut < part.fin; debut += lg) {
    const evs = part.evenements.filter(e => e.debut >= debut && e.debut < debut + lg);
    if (evs.some(e => e.notes.length)) oreille.phrases.push(evs);
  }
  oreille.ph = 0; oreille.erreurs = 0;
  dessinerOreille();
  setTimeout(ecouterPhrase, 400);
}

// Dessine la phrase en cours (notes trouvées visibles, les autres cachées) et les pavés.
function dessinerOreille() {
  const c = document.getElementById('oreille-contenu');
  vider(c);
  const m = oreille.morceau;
  c.appendChild(el('h2', '', '👂 ' + m.titre));
  c.appendChild(el('p', 'consigne-sable', 'Phrase ' + (oreille.ph + 1) + ' / ' + oreille.phrases.length + ' · erreurs : ' + oreille.erreurs));
  const evs = oreille.phrases[oreille.ph];
  const notesPhrase = evs.filter(e => e.notes.length);
  const debut = evs[0].debut - (evs[0].debut % (oreille.partition.temps * 2));
  const part = { temps: oreille.partition.temps, evenements: evs.map((e, i) => {
    const rang = notesPhrase.indexOf(e);
    const visible = !e.notes.length || rang < oreille.k;
    // Notes à trouver : totalement invisibles (sinon on pourrait les lire au lieu de les écouter)
    return { debut: e.debut - debut, d: e.d, notes: e.notes, opacite: visible ? 1 : 0, cachee: !visible };
  }), fin: oreille.partition.temps * 4 };
  const boite = el('div', 'defile');
  const svg = svgEl('svg', { class: 'portee', role: 'img', 'aria-label': 'Phrase à retrouver' });
  boite.appendChild(svg); c.appendChild(boite);
  const rendu = dessinerPartition(svg, part, { largeurCroche: 30, echelle: reglages.zoom, mesuresMin: 2, couleur: (i) => (part.evenements[i].notes.length && notesPhrase.indexOf(evs[i]) < oreille.k ? '#58a700' : undefined) });
  // Un « ? » au milieu de la portée pour chaque note à trouver (sans indiquer sa hauteur)
  part.evenements.forEach((e, i) => {
    if (!e.cachee) return;
    const t = svgEl('text', { x: rendu.mp.xNote(e.debut), y: yDuPas(34) + 6, class: 'nom', fill: notesPhrase.indexOf(evs[i]) === oreille.k ? '#1899d6' : '#bbb' });
    t.textContent = '?'; svg.appendChild(t);
  });
  const l = el('div', 'ligne centre');
  l.appendChild(bouton('🔊 Écouter la phrase', 'bleu', ecouterPhrase));
  l.appendChild(bouton('💡 Note suivante', 'blanc petit', () => { const n = notesPhrase[oreille.k].notes[0]; jouerNote(midiDuPas(n.p, n.a), 2.5); oreille.erreurs++; }));
  const bSax = bouton(oreille.sax ? '🎷 Sax : oui' : '🎷 Répondre au sax', 'blanc petit', () => { oreille.sax = !oreille.sax; if (!oreille.sax) arreterMicro(); dessinerOreille(); });
  bSax.setAttribute('aria-pressed', oreille.sax ? 'true' : 'false');
  l.appendChild(bSax);
  const bExp = bouton(oreille.expert ? '⭐ Expert : toute la gamme' : '⭐ Mode expert', 'blanc petit', () => { oreille.expert = !oreille.expert; dessinerOreille(); });
  bExp.setAttribute('aria-pressed', oreille.expert ? 'true' : 'false');
  l.appendChild(bExp);
  c.appendChild(l);
  // Pavés : notes du morceau (facile) ou toute la gamme entre la plus grave et la plus aiguë (expert)
  const toutes = [];
  oreille.partition.evenements.forEach(e => e.notes.forEach(n => toutes.push(n)));
  let pavesNotes = toutes;
  if (oreille.expert) {
    const pMin = Math.min(...toutes.map(n => n.p)), pMax = Math.max(...toutes.map(n => n.p));
    pavesNotes = [];
    for (let p = pMin; p <= pMax; p++) pavesNotes.push({ p: p, a: 0 });
    toutes.filter(n => n.a).forEach(n => pavesNotes.push(n));
  }
  oreille.paves = creerPaves(c, pavesNotes, (n, pave) => proposerNoteOreille(n, pave));
  if (oreille.sax) {
    const aff = creerAccordeur(c);
    let derniere = null;
    const rappel = (info) => {
      aff.maj(info);
      if (info.stable && info.midiEcrit !== null && info.midiEcrit !== derniere) {
        derniere = info.midiEcrit;
        proposerNoteOreille(noteDuMidi(info.midiEcrit), null);
      }
      if (info.midiEcrit === null) derniere = null;
    };
    if (micro.actif) micro.rappel = rappel;
    else demarrerMicro(rappel).catch(() => { toast('Micro indisponible.', 'erreur'); oreille.sax = false; });
  }
}

// Coupe la phrase en cours de lecture (évite que deux phrases se superposent).
function arreterPhrase() {
  (oreille.poignees || []).forEach(h => { try { h.arreter(); } catch (e) { /* déjà terminée */ } });
  oreille.poignees = [];
}

// Joue la phrase en cours, en rythme. Renvoie sa durée en secondes (pour attendre la fin avant la suite).
function ecouterPhrase() {
  const c = assurerAudio(); if (!c) return 0;
  arreterPhrase();
  const evs = oreille.phrases[oreille.ph];
  const spc = secondes(1, Math.min(100, oreille.morceau.tempo));
  const d0 = evs[0].debut;
  const fin = Math.max(...evs.map(e => e.debut + e.d)) - d0;
  chargerInstrument(reglages.instrument).then(() => {
    const t0 = ctxAudio.currentTime + 0.1;
    evs.forEach(e => e.notes.forEach(n => oreille.poignees.push(jouerNote(midiDuPas(n.p, n.a), e.d * spc * 0.92, t0 + (e.debut - d0) * spc))));
  });
  return fin * spc + 0.1;
}

// L’élève propose une note (pavé ou sax).
function proposerNoteOreille(n, pave) {
  const notesPhrase = oreille.phrases[oreille.ph].filter(e => e.notes.length);
  const attendue = notesPhrase[oreille.k].notes[0];
  arreterPhrase(); // la note jouée par l’élève ne se mélange pas avec la phrase
  if (midiDuPas(n.p, n.a) === midiDuPas(attendue.p, attendue.a)) {
    oreille.k++; oreille.fautesIci = 0;
    if (oreille.k >= notesPhrase.length) {
      sonBravo();
      oreille.k = notesPhrase.length;
      dessinerOreille();
      setTimeout(() => {
        // On réécoute la phrase réussie en entier, puis la suivante démarre après une courte pause
        const duree = ecouterPhrase();
        oreille.ph++; oreille.k = 0;
        if (oreille.ph >= oreille.phrases.length) { setTimeout(finirOreille, duree * 1000 + 800); return; }
        setTimeout(() => { if (vueActuelle !== 'oreille') return; dessinerOreille(); ecouterPhrase(); }, duree * 1000 + 900);
      }, 300);
      return;
    }
    dessinerOreille();
  } else {
    oreille.erreurs++; oreille.fautesIci++;
    sonOups(); vibrer(50);
    if (pave) { pave.classList.remove('secoue'); void pave.offsetWidth; pave.classList.add('secoue'); }
    if (oreille.fautesIci >= 2) oreille.paves.forEach(p => p.classList.toggle('indice', midiDuPas(p._note.p, p._note.a) === midiDuPas(attendue.p, attendue.a)));
    const info = document.querySelector('#oreille-contenu .consigne-sable');
    if (info) info.textContent = 'Phrase ' + (oreille.ph + 1) + ' / ' + oreille.phrases.length + ' · erreurs : ' + oreille.erreurs + ' · la note cherchée est ' + (midiDuPas(attendue.p, attendue.a) > midiDuPas(n.p, n.a) ? 'plus aiguë ⬆' : 'plus grave ⬇');
  }
}

// Fin du morceau : étoiles selon le nombre d’erreurs.
function finirOreille() {
  arreterMicro();
  const nb = oreille.partition.evenements.filter(e => e.notes.length).length;
  const taux = oreille.erreurs / nb;
  const etoiles = taux <= 0.05 ? 3 : (taux <= 0.25 ? 2 : 1);
  progres.morceaux[oreille.morceau.id] = Math.max(etoiles, progres.morceaux[oreille.morceau.id] || 0);
  ajouterXp(5 + etoiles * 3);
  const c = document.getElementById('oreille-contenu');
  vider(c);
  const r = el('div', 'resultat');
  const masc = svgEl('svg', { viewBox: '0 0 100 100', width: 110, height: 110, 'aria-hidden': 'true' });
  dessinerMascotte(masc, 'joie'); r.appendChild(masc);
  r.appendChild(el('h2', '', avecPrenom('BELLE OREILLE {p} !')));
  r.appendChild(etoilesHtml(etoiles, 'grosses-etoiles'));
  r.appendChild(el('p', '', oreille.morceau.titre + ' retrouvé avec ' + oreille.erreurs + ' erreur(s).'));
  const l = el('div', 'ligne centre');
  l.appendChild(bouton('▶ Écouter tout le morceau', 'geant', () => ouvrirLecteur(partitionDuMorceau(oreille.morceau), { type: 'morceau', id: oreille.morceau.id })));
  l.appendChild(bouton('👂 Autre morceau', 'blanc', afficherOreille));
  r.appendChild(l); c.appendChild(r);
  sonFanfare(); confettis();
}

/* ===== SECTION : Sax libre (accordeur) ===== */

// Page de l’accordeur : affiche la note jouée (écrite pour sax alto) sur la portée.
function afficherAccordeur() {
  arreterMicro();
  const c = document.getElementById('accordeur-contenu');
  vider(c);
  c.appendChild(el('h2', '', 'SAX LIBRE 🎷'));
  c.appendChild(el('p', '', 'Joue ce que tu veux : je te montre la note sur la portée et si tu es juste.'));
  const svg = nouvellePortee(c, 'Note jouée');
  dessinerNotesSimples(svg, [], { largeurMin: 300 });
  const zone = el('div', ''); c.appendChild(zone);
  const l = el('div', 'ligne centre');
  const go = bouton('🎤 Allumer le micro', 'geant', () => {
    if (micro.actif) { arreterMicro(); go.textContent = '🎤 Allumer le micro'; vider(zone); return; }
    vider(zone);
    const aff = creerAccordeur(zone);
    let derniere = null;
    demarrerMicro((info) => {
      aff.maj(info);
      if (info.stable && info.midiEcrit !== derniere && info.midiEcrit !== null) {
        derniere = info.midiEcrit;
        const n = noteDuMidi(info.midiEcrit);
        if (n.p >= 24 && n.p <= 46) dessinerNotesSimples(svg, [{ p: n.p, a: n.a, d: 4 }], { largeurMin: 300, noms: true });
      }
    }).then(() => { go.textContent = '⏹ Éteindre le micro'; }).catch(err => aff.message('Micro indisponible : ' + (err.message || 'autorise le micro') + '.'));
  });
  l.appendChild(go);
  l.appendChild(bouton('🔊 La 440 Hz (son réel)', 'bleu', () => { assurerAudio(); jouerSynthe(440, 2, ctxAudio.currentTime + 0.02, 0.8); }));
  c.appendChild(l);
  c.appendChild(el('p', 'consigne-sable', 'Pour s’accorder : le La 440 Hz correspond au Fa♯ aigu écrit du sax alto. Pousse le bec si tu es trop bas, tire-le si tu es trop haut.'));
}

/* ===== SECTION : Repères ===== */

let ongletRepere = 0;

// Page mémo en onglets (pas de longue page à faire défiler) : lignes, phares, durées, silences, altérations, doigtés.
function afficherReperes() {
  const c = document.getElementById('reperes-contenu');
  vider(c);
  const onglets = [];
  const bloc = (titre, notes, texte, opts) => {
    const carte = el('div', 'carte');
    if (notes) {
      const svg = svgEl('svg', { class: 'portee', role: 'img', 'aria-label': titre });
      dessinerNotesSimples(svg, notes, Object.assign({ noms: true, largeurMin: 320, espacement: 58 }, opts || {}));
      carte.appendChild(svg);
    }
    if (texte) texte.forEach(t => carte.appendChild(colorer(el('p'), t)));
    const ecoute = (notes || []).filter(n => !n.silence);
    if (ecoute.length && !(opts && opts.muet)) carte.appendChild(bouton('🔊 Écouter', 'bleu petit', () => { assurerAudio(); chargerInstrument(reglages.instrument).then(() => jouerSuite(ecoute.map(n => ({ p: n.p, a: n.a || 0 })), 100)); }));
    onglets.push({ titre: titre, carte: carte });
  };
  bloc('Lignes', [30, 32, 34, 36, 38].map(p => ({ p: p, d: 4 })), ['Les 5 lignes, de bas en haut : Mi – Sol – Si – Ré – Fa.']);
  bloc('Interlignes', [31, 33, 35, 37].map(p => ({ p: p, d: 4 })), ['Les 4 interlignes, de bas en haut : Fa – La – Do – Mi.']);
  bloc('Phares', [{ p: 28, d: 4 }, { p: 32, d: 4 }, { p: 34, d: 4 }], ['Do grave : le petit trait sous la portée.', 'Sol : la ligne entourée par la clé de sol.', 'Si : la ligne du milieu.']);
  bloc('Durées', DUREES.map(x => ({ p: 34, d: x.d })), DUREES.map(x => x.nom + ' = ' + x.temps), { noms: false, espacement: 52, muet: true });
  bloc('Silences', DUREES.map(x => ({ silence: true, d: x.d })), DUREES.map(x => x.silence + ' = ' + x.temps), { noms: false, espacement: 52, muet: true });
  bloc('♯ ♭ ♮', [{ p: 31, a: 1, d: 4 }, { p: 34, a: -1, d: 4 }], ['♯ dièse : un demi-ton plus aigu.', '♭ bémol : un demi-ton plus grave.', '♮ bécarre : annule le dièse ou le bémol.']);
  bloc('Doigtés', null, ['Si : index gauche.', 'La : index + majeur gauches.', 'Sol : index + majeur + annulaire gauches.', 'Do aigu : majeur gauche seul.',
    'Fa : main gauche (3 doigts) + index droit.', 'Mi : main gauche + index et majeur droits.', 'Ré : les six doigts.', 'Do grave : les six doigts + grosse clé du petit doigt droit.',
    'Ré aigu et au-dessus : mêmes doigtés + clé d’octave (pouce gauche).', 'Fa♯ : comme Fa, mais majeur droit au lieu de l’index.']);
  bloc('Sax alto', null, ['Le saxophone alto est en mi♭ : quand tu lis un Do, le son réel est un Mi♭, plus grave.', 'L’appli joue le vrai son du sax alto (réglable dans les réglages).']);
  const barre = el('div', 'onglets');
  onglets.forEach((o, i) => {
    const b = bouton(o.titre, 'blanc petit', () => { ongletRepere = i; afficherReperes(); });
    b.setAttribute('aria-pressed', i === ongletRepere ? 'true' : 'false');
    barre.appendChild(b);
  });
  c.appendChild(barre);
  c.appendChild((onglets[ongletRepere] || onglets[0]).carte);
  const l = el('div', 'ligne'); l.appendChild(bouton('🖨️ Fiches mémo à imprimer', 'jaune petit', () => montrerVue('fiches'))); c.appendChild(l);
}
