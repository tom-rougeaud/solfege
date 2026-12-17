/*
 * Projet : Solfax  ·  Version : 2.1.0  ·  Date : 17/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.5 (Anthropic)
 *
 * Module : moteur d’exercices (leçons et défis chronométrés) et les 15 types d’exercices.
 * Règle pédagogique : un indice au premier échec, la correction expliquée au second,
 * et chaque erreur est reprise à la fin de la leçon.
 */

/* ===== SECTION : Constantes ===== */

// Décalage de la note sous le doigt (px) pour qu’elle reste visible au-dessus du pouce
const DECALAGE_DOIGT_Y = 60;
const DECALAGE_FANTOME_Y = 74, DECALAGE_FANTOME_X = 46;
// Tempo des exercices d’écoute et de rythme (noires par minute)
const TEMPO_EXO = 80;
// Encouragements ; certains s’accordent selon le genre choisi (fonctions)
const BRAVOS = ['Bravo {p} !', 'Super !', 'Génial !', 'Excellent !', 'Bien joué {p} !', 'Parfait !', 'Tu gères {p} !', 'Magnifique !',
  () => accord('Tu es un champion !', 'Tu es une championne !', 'Tu es un(e) champion(ne) !'),
  () => accord('Quel musicien !', 'Quelle musicienne !', 'Quel(le) musicien(ne) !'),
  () => accord('Tu es fort {p} !', 'Tu es forte {p} !', 'Tu es fort(e) {p} !')];
// Nombre maximal de reprises d’un même exercice raté
const REPRISES_MAX = 2;

/* ===== SECTION : État de la session ===== */

let session = null;

// Prépare la liste des exercices d’une leçon (les groupes gardent leur ordre, pour une difficulté qui monte).
function preparerFile(lecon) {
  const file = [];
  lecon.exos.forEach(([type, p]) => {
    const n = p.n || 1;
    let precedent;
    for (let i = 0; i < n; i++) {
      const exo = genererExo(type, p, precedent);
      precedent = exo.cle;
      file.push(exo);
    }
  });
  return file;
}

// Crée un exercice concret (note cible tirée au hasard, en évitant de répéter la précédente).
function genererExo(type, p, eviter) {
  const pool = (p.notes || []).map(lireNote);
  const exo = { type: type, p: p, pool: pool, essais: 0 };
  if (pool.length) {
    exo.cible = auHasard(pool, eviter !== undefined ? eviter : undefined);
    if (eviter && pool.length > 1 && exo.cible.p === eviter.p && exo.cible.a === eviter.a) exo.cible = auHasard(pool.filter(n => n.p !== eviter.p || n.a !== eviter.a));
    exo.cle = exo.cible;
  }
  if (p.valeurs) { exo.valeur = auHasard(p.valeurs, eviter); exo.cle = exo.valeur; }
  if (p.motifs) exo.motif = auHasard(p.motifs);
  return exo;
}

// Lance une leçon (mode « lecon ») ou un défi (mode « defi »).
function demarrerSession(s) {
  arreterTout();
  session = Object.assign({ index: 0, erreurs: 0, bons: 0, combo: 0, comboMax: 0, termine: false, reecrits: 0 }, s);
  document.body.classList.add('plein-jeu');
  montrerVue('exo');
  const barre = document.getElementById('exo-barre-boite');
  barre.classList.toggle('chrono', session.mode === 'defi');
  if (session.mode === 'defi') {
    session.fin = Date.now() + session.duree * 1000;
    session.minuterie = setInterval(tictac, 200);
    tictac();
  }
  afficherExo();
}

// Défi : met à jour la barre de temps et termine quand le temps est écoulé.
function tictac() {
  if (!session || session.mode !== 'defi') return;
  const reste = Math.max(0, session.fin - Date.now());
  document.getElementById('exo-barre').style.width = (100 * reste / (session.duree * 1000)) + '%';
  if (reste <= 0) finirSession();
}

// Exercice en cours.
function exoCourant() {
  if (session.mode === 'defi') return session.exo;
  return session.file[session.index];
}

// Affiche l’exercice en cours.
function afficherExo() {
  if (!session || session.termine) return;
  const zone = document.getElementById('exo-zone');
  if (session.nettoyer) { session.nettoyer(); session.nettoyer = null; }
  vider(zone);
  document.getElementById('exo-retour').classList.add('masque');
  if (session.mode === 'defi') {
    session.exo = genererExo(session.base, session.params, session.exo && session.exo.cle);
  } else {
    document.getElementById('exo-barre').style.width = (100 * session.index / session.file.length) + '%';
  }
  const exo = exoCourant();
  // Micro et voix restent allumés seulement pour les exercices qui en ont besoin
  if (exo.type !== 'voix' && session.ecoute) { session.ecoute.arreter(); session.ecoute = null; }
  if (exo.type !== 'sax' && micro.actif) arreterMicro();
  afficherCombo();
  try {
    TYPES_EXO[exo.type](exo, api(exo, zone));
  } catch (e) {
    // Exercice impossible (contenu erroné) : on passe au suivant plutôt que de bloquer
    suivant();
  }
}

// Outils donnés à chaque exercice.
function api(exo, zone) {
  return {
    zone: zone,
    defi: session.mode === 'defi',
    consigne: (t) => { colorer(document.getElementById('exo-consigne'), (exo.revu ? '🔁 ' : '') + t); },
    repondre: (bon, info) => repondre(exo, bon, info || {}),
    nettoyage: (f) => { session.nettoyer = f; }
  };
}

/* ===== SECTION : Réponses, indices, corrections ===== */

// Traite une réponse. info : {correction, indice, reessayer()}.
function repondre(exo, bon, info) {
  if (!session || session.termine || session.attente) return;
  if (session.mode === 'defi') return repondreDefi(exo, bon, info);
  if (bon) {
    session.bons++; session.combo++; session.comboMax = Math.max(session.comboMax, session.combo);
    sonBravo(); vibrer(20);
    const b = auHasard(BRAVOS);
    let msg = avecPrenom(typeof b === 'function' ? b() : b);
    if (exo.revu) msg = '🔁 Erreur rattrapée ! ' + msg;
    if (session.combo === 3 || session.combo === 5 || session.combo % 10 === 0) msg += ' 🔥 ' + session.combo + ' d’affilée !';
    if (info.correction) msg += ' ' + info.correction;
    afficherRetour(true, msg, 'Continuer', suivant, 1500);
    return;
  }
  session.combo = 0;
  sonOups(); vibrer(80);
  if (exo.essais === 0) {
    session.erreurs++;
    // Toute erreur est reprise à la fin de la leçon (une copie de l’exercice, même note)
    if ((exo.revu || 0) < REPRISES_MAX) {
      const copie = genererExo(exo.type, exo.p);
      copie.revu = (exo.revu || 0) + 1;
      if (exo.cible) { copie.cible = exo.cible; copie.cle = exo.cible; }
      if (exo.valeur) copie.valeur = exo.valeur;
      if (exo.motif) copie.motif = exo.motif;
      session.file.push(copie);
      session.aReprendre = (session.aReprendre || 0) + 1;
    }
  }
  exo.essais++;
  // Premier échec : un indice et un nouvel essai (si l’exercice le permet)
  if (exo.essais === 1 && info.reessayer) {
    afficherRetour(false, 'Pas tout à fait… ' + (info.indice || 'Regarde bien et réessaie !'), 'Réessayer', () => {
      document.getElementById('exo-retour').classList.add('masque');
      info.reessayer();
    });
    return;
  }
  // Second échec : la correction ; l’exercice reviendra à la fin de la leçon
  afficherRetour(false, (info.correction || 'Ce n’est pas grave !') + ' On le reprendra à la fin.', 'Continuer', suivant);
  afficherCombo();
}

// Défi : pas de second essai, on enchaîne vite.
function repondreDefi(exo, bon, info) {
  if (bon) {
    session.bons++; session.combo++; session.comboMax = Math.max(session.comboMax, session.combo);
    sonBravo(); vibrer(15);
    session.attente = true;
    setTimeout(() => { session.attente = false; afficherExo(); }, 250);
  } else {
    session.erreurs++; session.combo = 0;
    sonOups(); vibrer(60);
    session.attente = true;
    document.getElementById('exo-consigne').textContent = '✗ ' + (info.correctionCourte || info.correction || '');
    setTimeout(() => { session.attente = false; afficherExo(); }, 900);
  }
  afficherCombo();
}

// Affiche le bandeau de retour (vert ou rouge) en bas de l’écran.
function afficherRetour(bon, texte, libelle, action, auto) {
  const r = document.getElementById('exo-retour');
  r.className = 'retour ' + (bon ? 'bon' : 'mauvais');
  colorer(document.getElementById('exo-retour-texte'), (bon ? '✔ ' : '✗ ') + texte);
  const b = document.getElementById('btn-exo-continuer');
  b.textContent = libelle;
  b.className = 'btn ' + (bon ? '' : 'rouge');
  let fait = false;
  const go = () => { if (fait) return; fait = true; clearTimeout(minuteur); action(); };
  b.onclick = go;
  const minuteur = auto && !window.matchMedia('(prefers-reduced-motion: reduce)').matches ? setTimeout(go, auto) : null;
  r.classList.remove('masque');
  b.focus({ preventScroll: true });
}

// Passe à l’exercice suivant ou termine la leçon.
function suivant() {
  if (!session) return;
  document.getElementById('exo-retour').classList.add('masque');
  session.index++;
  if (session.index >= session.file.length) { finirSession(); return; }
  const ex = session.file[session.index];
  if (ex.revu && !session.annonceReprise) {
    session.annonceReprise = true;
    toast('🔁 Maintenant, on reprend tes erreurs !');
  }
  afficherExo();
}

// Affiche la série de bonnes réponses.
function afficherCombo() {
  const c = document.getElementById('exo-combo');
  c.textContent = session && session.combo >= 2 ? '🔥' + session.combo : (session && session.mode === 'defi' ? '✔' + session.bons : '');
}

// Arrête micro, voix, minuteries et sons de la session.
function arreterTout() {
  if (!session) return;
  clearInterval(session.minuterie);
  if (session.nettoyer) { session.nettoyer(); session.nettoyer = null; }
  if (session.ecoute) { session.ecoute.arreter(); session.ecoute = null; }
  arreterMicro();
}

// Quitte la session en cours (bouton ✕).
function quitterSession() {
  if (!session) return;
  arreterTout();
  session.termine = true;
  session = null;
  document.body.classList.remove('plein-jeu');
  montrerVue(dernierEcranHorsJeu || 'parcours');
}

/* ===== SECTION : Aides d’affichage pour les exercices ===== */

// Crée une portée dans la zone d’exercice.
function nouvellePortee(zone, aria) {
  const cadre = el('div', 'cadre-portee');
  const svg = svgEl('svg', { class: 'portee', role: 'img', 'aria-label': aria || 'Portée' });
  cadre.appendChild(svg);
  zone.appendChild(cadre);
  return svg;
}

// Crée une grille de boutons de réponse ; renvoie le conteneur.
// Les boutons sont présentés dans un ordre aléatoire (séries toujours différentes) ; surChoix reçoit l’index d’origine.
function grilleChoix(zone, libelles, surChoix, garderOrdre) {
  const g = el('div', 'choix');
  const ordre = libelles.map((_, i) => i);
  (garderOrdre ? ordre : melanger(ordre)).forEach(i => {
    const lib = libelles[i];
    const b = bouton('', 'blanc', () => surChoix(i, b, lib));
    colorer(b, lib);
    g.appendChild(b);
  });
  zone.appendChild(g);
  return g;
}

// Noms proposés pour une note : ceux de la leçon (« pool ») ou les 7 noms (avec altérations si besoin).
function nomsProposes(exo) {
  const altere = exo.pool.some(n => n.a);
  if (exo.p.choix === 'pool') {
    const vus = [];
    exo.pool.slice().sort((u, v) => midiDuPas(u.p, u.a) % 12 - midiDuPas(v.p, v.a) % 12 || u.p - v.p).forEach(n => { const s = nomNote(n.p, n.a); if (!vus.includes(s)) vus.push(s); });
    return vus;
  }
  if (!altere) return NOMS.slice();
  return NOMS.slice();
}

// Note correspondant à un nom choisi (« Sol », « Fa♯ »), dans l’octave la plus proche de la note de référence.
function noteDuNom(nom, pRef) {
  const rang = NOMS.indexOf(nom.replace(/[♯♭]/g, ''));
  const a = /♯/.test(nom) ? 1 : (/♭/.test(nom) ? -1 : 0);
  if (rang < 0) return { p: pRef, a: 0 };
  let p = Math.floor(pRef / 7) * 7 + rang;
  if (p - pRef > 3) p -= 7; else if (pRef - p > 3) p += 7;
  return { p: p, a: a };
}

// Note jouée à l’écoute : écrite sur la portée et entendue.
function ecouterNote(n, duree) { assurerAudio(); chargerInstrument(reglages.instrument); jouerNote(midiDuPas(n.p, n.a), duree || 0.9); }

/* ===== SECTION : Les types d’exercices ===== */

const TYPES_EXO = {

  // Question à choix (avec, en option, des notes à regarder).
  qcm(exo, a) {
    a.consigne(exo.p.q);
    // La mascotte pose la question (petite touche ludique)
    const m = svgEl('svg', { viewBox: '0 0 100 100', width: 96, height: 96, 'aria-hidden': 'true' });
    dessinerMascotte(m, 'normal');
    const boite = el('div', 'ligne centre'); boite.appendChild(m); a.zone.appendChild(boite);
    if (exo.p.notes) dessinerNotesSimples(nouvellePortee(a.zone), exo.pool.map(n => ({ p: n.p, a: n.a })));
    grilleChoix(a.zone, exo.p.choix, (i, b) => {
      if (i === exo.p.bonne) { b.classList.add('juste'); a.repondre(true); }
      else { b.classList.add('faux'); a.repondre(false, { indice: 'Relis le repère de la leçon.', correction: 'La bonne réponse : ' + exo.p.choix[exo.p.bonne] + '.', reessayer: () => {} }); }
    });
  },

  // Nommer la note affichée.
  nommer(exo, a) {
    const n = exo.cible;
    a.consigne('Quelle est cette note ?');
    const svg = nouvellePortee(a.zone, 'Une note sur la portée');
    const dessiner = (aide) => {
      const liste = [{ p: n.p, a: n.a, d: 2 }];
      dessinerNotesSimples(svg, liste, { largeurMin: 260 });
      if (aide) {
        // Indice : on surligne la ligne du Sol (repère de la clé de sol)
        svg.appendChild(svgEl('line', { x1: 40, x2: 250, y1: yDuPas(32), y2: yDuPas(32), stroke: '#ffc800', 'stroke-width': 5, opacity: 0.7 }));
        const t = svgEl('text', { x: 236, y: yDuPas(32) - 6, class: 'nom', fill: '#b88700' }); t.textContent = 'Sol'; svg.appendChild(t);
      }
    };
    dessiner(false);
    const bonne = nomNote(n.p, n.a);
    const ecart = n.p - 32;
    const indice = ecart === 0 ? 'La ligne jaune, c’est Sol… et ta note est posée dessus !' : 'La ligne jaune, c’est Sol. Compte les marches ' + (ecart > 0 ? 'en montant ⬆.' : 'en descendant ⬇.');
    grilleChoix(a.zone, nomsProposes(exo), (i, b, lib) => {
      // On entend la note choisie (et non la bonne réponse)
      ecouterNote(lib === bonne ? n : noteDuNom(lib, n.p), 0.6);
      if (lib === bonne) { b.classList.add('juste'); a.repondre(true); }
      else {
        b.classList.add('faux');
        if (!a.defi) dessiner(true);
        a.repondre(false, { indice: indice, correction: 'C’était ' + nomRepere(n.p, n.a) + '.', correctionCourte: bonne, reessayer: () => {} });
      }
    });
  },

  // Placer la note demandée sur la portée (toucher ou glisser ; la note apparaît au-dessus du doigt).
  placer(exo, a) {
    const n = exo.cible;
    a.consigne('Place le ' + nomRepere(n.p, n.a) + ' sur la portée');
    const svg = nouvellePortee(a.zone, 'Portée : touche pour placer la note');
    const info = dessinerNotesSimples(svg, [], { largeurMin: 300 });
    const xNote = info.x0 + (300 - info.x0) / 2;
    let apercu = null, bande = null, fini = false;
    const pasAu = (e) => {
      const decal = e.pointerType === 'touch' ? DECALAGE_DOIGT_Y : 0;
      const pt = pointDansSvg(svg, e.clientX, e.clientY - decal);
      return Math.max(PAS_MIN - 1, Math.min(PAS_MAX + 1, pasDuY(pt.y)));
    };
    const montrer = (p) => {
      if (apercu) apercu.remove();
      if (bande) bande.remove();
      bande = svgEl('rect', { x: 20, width: 270, y: yDuPas(p) - 6, height: 12, fill: '#1cb0f6', opacity: 0.15, rx: 6 });
      svg.appendChild(bande);
      apercu = dessinerNotes(svg, xNote, [{ p: p, a: n.a }], 2, { couleur: '#1899d6', opacite: 0.75 });
    };
    const bas = (e) => { if (fini) return; e.preventDefault(); svg.setPointerCapture(e.pointerId); svg._appui = true; montrer(pasAu(e)); };
    const bouge = (e) => { if (svg._appui) montrer(pasAu(e)); };
    const haut = (e) => {
      if (!svg._appui || fini) return;
      svg._appui = false;
      const p = pasAu(e);
      if (bande) bande.remove();
      if (apercu) apercu.remove();
      const bon = p === n.p;
      const pose = dessinerNotes(svg, xNote, [{ p: p, a: n.a }], 2, { couleur: bon ? '#58a700' : '#ea2b2b' });
      ecouterNote({ p: p, a: n.a }, 0.6);
      if (bon) { fini = true; a.repondre(true); return; }
      a.repondre(false, {
        indice: 'C’est ' + (n.p > p ? 'plus haut ⬆' : 'plus bas ⬇') + '.',
        correction: 'Le ' + nomRepere(n.p, n.a) + ' était ici (en vert).',
        correctionCourte: nomRepere(n.p, n.a),
        reessayer: () => pose.remove()
      });
      if (exo.essais >= 2 || a.defi) { fini = true; dessinerNotes(svg, xNote + 34, [n], 2, { couleur: '#58a700' }); }
    };
    svg.addEventListener('pointerdown', bas);
    svg.addEventListener('pointermove', bouge);
    svg.addEventListener('pointerup', haut);
    svg.addEventListener('pointercancel', () => { svg._appui = false; if (apercu) apercu.remove(); if (bande) bande.remove(); });
  },

  // Ligne ou interligne ?
  ligne(exo, a) {
    const n = exo.cible;
    a.consigne('Cette note est…');
    dessinerNotesSimples(nouvellePortee(a.zone), [{ p: n.p, a: 0, d: 2 }], { largeurMin: 260 });
    const bonne = surLigne(n.p) ? 0 : 1;
    grilleChoix(a.zone, ['— sur une ligne', '▭ dans un interligne'], (i, b) => {
      if (i === bonne) { b.classList.add('juste'); a.repondre(true); }
      else { b.classList.add('faux'); a.repondre(false, { correction: bonne ? 'Elle est entre deux lignes : dans un interligne.' : 'La ligne la traverse : elle est sur une ligne.', correctionCourte: bonne ? 'interligne' : 'ligne' }); }
    });
  },

  // Quelle note est la plus aiguë (ou la plus grave) sur la portée ?
  visuhaut(exo, a) {
    let p1 = 28 + Math.floor(Math.random() * 14), p2;
    do { p2 = 28 + Math.floor(Math.random() * 14); } while (Math.abs(p2 - p1) < 2);
    const aigu = Math.random() < 0.5;
    a.consigne(aigu ? 'Touche la note la plus AIGUË 🐦' : 'Touche la note la plus GRAVE 🐻');
    const svg = nouvellePortee(a.zone);
    dessinerNotesSimples(svg, [{ p: p1, d: 2 }, { p: p2, d: 2 }], { largeurMin: 300, couleurs: ['#e5484d', '#0090ff'] });
    const bonne = (aigu ? p1 > p2 : p1 < p2) ? 0 : 1;
    grilleChoix(a.zone, ['🔴 Note 1', '🔵 Note 2'], (i, b) => {
      jouerSuite([{ p: p1 }, { p: p2 }], 110);
      if (i === bonne) { b.classList.add('juste'); a.repondre(true); }
      else { b.classList.add('faux'); a.repondre(false, { correction: 'Plus une note est haute, plus elle est aiguë.', correctionCourte: 'note ' + (bonne + 1) }); }
    });
  },

  // Écoute : la 2e note est-elle plus aiguë ou plus grave ?
  hautbas(exo, a) {
    const m1 = 62 + Math.floor(Math.random() * 16);
    let m2;
    do { m2 = 62 + Math.floor(Math.random() * 16); } while (Math.abs(m2 - m1) < (a.defi ? 2 : 3));
    const n1 = noteDuMidi(m1), n2 = noteDuMidi(m2);
    a.consigne('Écoute : la 2e note est…');
    const svg = nouvellePortee(a.zone);
    dessinerNotesSimples(svg, [], { largeurMin: 300 });
    const ecouter = () => { assurerAudio(); chargerInstrument(reglages.instrument).then(() => jouerSuite([n1, n2], 70)); };
    ecouter();
    const l = el('div', 'ligne centre'); l.appendChild(bouton('🔊 Réécouter', 'bleu', ecouter)); a.zone.appendChild(l);
    const bonne = m2 > m1 ? 0 : 1;
    grilleChoix(a.zone, ['⬆ Plus aiguë', '⬇ Plus grave'], (i, b) => {
      dessinerNotesSimples(svg, [{ p: n1.p, a: n1.a }, { p: n2.p, a: n2.a }], { largeurMin: 300 });
      if (i === bonne) { b.classList.add('juste'); a.repondre(true); }
      else { b.classList.add('faux'); a.repondre(false, { correction: 'Elle était ' + (bonne ? 'plus grave ⬇' : 'plus aiguë ⬆') + '. Regarde : elle est ' + (bonne ? 'plus bas' : 'plus haut') + ' sur la portée.', correctionCourte: bonne ? 'plus grave' : 'plus aiguë' }); }
    });
  },

  // Durée d’une note (nom ou nombre de temps).
  valeur(exo, a) {
    const d = exo.valeur, info = infoDuree(d);
    const parNom = Math.random() < 0.5;
    a.consigne(parNom ? 'Comment s’appelle cette note ?' : 'Combien de temps dure cette note ?');
    dessinerNotesSimples(nouvellePortee(a.zone), [{ p: 34, d: d }], { largeurMin: 260 });
    const ecouter = () => {
      const c = assurerAudio(); if (!c) return;
      chargerInstrument(reglages.instrument).then(() => {
        const t = ctxAudio.currentTime + 0.1, spc = secondes(1, TEMPO_EXO);
        for (let k = 0; k < Math.max(2, d); k += 2) clic(t + k * spc, k === 0);
        jouerNote(midiDuPas(34), d * spc * 0.95, t);
      });
    };
    const l = el('div', 'ligne centre'); l.appendChild(bouton('🔊 Écouter avec le métronome', 'bleu', ecouter)); a.zone.appendChild(l);
    const valeurs = exo.p.valeurs.slice().sort((u, v) => u - v);
    const libelles = valeurs.map(v => parNom ? infoDuree(v).nom : infoDuree(v).temps);
    const bonne = valeurs.indexOf(d);
    grilleChoix(a.zone, libelles, (i, b) => {
      if (i === bonne) { b.classList.add('juste'); a.repondre(true, { correction: 'Une ' + info.nom + ' = ' + info.temps + '.' }); }
      else {
        b.classList.add('faux');
        a.repondre(false, { indice: d >= 8 ? 'Pas de tige ici…' : (d === 1 ? 'Regarde le petit drapeau.' : (d === 3 || d === 6 ? 'Le point allonge la note de la moitié.' : 'Regarde la couleur de la tête.')), correction: 'C’était une ' + info.nom + ' : ' + info.temps + '.', correctionCourte: parNom ? info.nom : info.temps, reessayer: valeurs.length > 2 ? () => {} : null });
      }
    });
  },

  // Nom ou durée d’un silence.
  silence(exo, a) {
    const d = exo.valeur, info = infoDuree(d);
    const parNom = Math.random() < 0.6;
    a.consigne(parNom ? 'Comment s’appelle ce silence ?' : 'Combien de temps dure ce silence ?');
    dessinerNotesSimples(nouvellePortee(a.zone), [{ silence: true, d: d }], { largeurMin: 260 });
    const valeurs = exo.p.valeurs.slice().sort((u, v) => u - v);
    const libelles = valeurs.map(v => parNom ? infoDuree(v).silence : infoDuree(v).temps);
    const bonne = valeurs.indexOf(d);
    grilleChoix(a.zone, libelles, (i, b) => {
      if (i === bonne) { b.classList.add('juste'); a.repondre(true); }
      else { b.classList.add('faux'); a.repondre(false, { indice: d === 8 ? 'Celui-ci pend sous la ligne.' : (d === 4 ? 'Celui-ci est posé sur la ligne.' : 'Compare avec le repère de la leçon.'), correction: 'C’était un(e) ' + info.silence + ' : ' + info.temps + '.', correctionCourte: parNom ? info.silence : info.temps, reessayer: () => {} }); }
    });
  },

  // Taper un rythme en mesure.
  rythme(exo, a) {
    const motif = exo.motif;
    const evs = []; let pos = 0;
    motif.forEach(d => { evs.push({ debut: pos, d: d, notes: [{ p: 34, a: 0 }] }); pos += d; });
    const part = { temps: 4, evenements: evs, fin: 8 };
    a.consigne('Écoute, puis tape le rythme 👏');
    const cadre = el('div', 'cadre-portee');
    const svg = svgEl('svg', { class: 'portee', role: 'img', 'aria-label': 'Rythme à taper' });
    cadre.appendChild(svg); a.zone.appendChild(cadre);
    const res = dessinerPartition(svg, part, { largeurCroche: 34 });
    svg.removeAttribute('width'); svg.removeAttribute('height');
    const spc = secondes(1, TEMPO_EXO);
    const colorer = (i, c) => { const g = res.groupes[i]; g.querySelectorAll('.glyphe').forEach(x => x.setAttribute('fill', c)); g.querySelectorAll('line').forEach(x => x.setAttribute('stroke', c)); };
    const ecouter = () => {
      const c = assurerAudio(); if (!c) return;
      chargerInstrument(reglages.instrument).then(() => {
        const t = ctxAudio.currentTime + 0.1;
        for (let k = 0; k < 4; k++) clic(t + k * 2 * spc, k === 0);
        evs.forEach(e => jouerNote(midiDuPas(34), e.d * spc * 0.9, t + 8 * spc + e.debut * spc));
      });
    };
    const etat = el('p', 'entendu', 'Appuie sur « Écouter », puis sur « À toi ».');
    const tap = bouton('👏', 'orange gros-tap', null);
    tap.disabled = true;
    const lignes = el('div', 'ligne centre');
    lignes.appendChild(bouton('🔊 Écouter', 'bleu', ecouter));
    const go = bouton('▶ À toi', '', () => lancer());
    go.dataset.principal = '1';
    lignes.appendChild(go);
    a.zone.appendChild(lignes); a.zone.appendChild(etat);
    const boiteTap = el('div', 'ligne centre'); boiteTap.appendChild(tap); a.zone.appendChild(boiteTap);
    let taps = [], tDebut = 0, enCours = false;
    const frappe = (e) => { if (e) e.preventDefault(); if (!enCours) return; taps.push(ctxAudio.currentTime - tDebut); vibrer(10); };
    tap.addEventListener('pointerdown', frappe);
    const clavier = (e) => { if (e.code === 'Space' && enCours) frappe(e); };
    document.addEventListener('keydown', clavier);
    a.nettoyage(() => document.removeEventListener('keydown', clavier));
    const lancer = () => {
      const c = assurerAudio(); if (!c || enCours) return;
      taps = []; enCours = true; go.disabled = true; tap.disabled = false;
      evs.forEach((e, i) => colorer(i, ENCRE));
      const t = ctxAudio.currentTime + 0.15;
      tDebut = t + 8 * spc;
      for (let k = 0; k < 8; k++) clic(t + k * 2 * spc, k % 4 === 0);
      etat.textContent = '1… 2… 3… 4… et à toi !';
      setTimeout(() => { etat.textContent = 'Tape !'; }, 8 * spc * 1000);
      setTimeout(() => juger(), (16 * spc + 0.45) * 1000 + 150);
    };
    const juger = () => {
      enCours = false; tap.disabled = true; go.disabled = false;
      const tol = Math.max(0.16, spc * 0.55);
      const libres = taps.slice();
      let ok = 0;
      evs.forEach((e, i) => {
        const att = e.debut * spc;
        const k = libres.findIndex(t => Math.abs(t - att) <= tol);
        if (k >= 0) { libres.splice(k, 1); ok++; colorer(i, '#58a700'); } else colorer(i, '#ea2b2b');
      });
      const bon = ok === evs.length && libres.length === 0;
      etat.textContent = ok + ' / ' + evs.length + ' notes au bon moment' + (libres.length ? ' · ' + libres.length + ' tape(s) en trop' : '');
      if (bon) a.repondre(true);
      else a.repondre(false, { indice: 'Les notes rouges sont décalées. Réécoute et compte bien.', correction: 'Écoute encore le rythme : tu y es presque !', reessayer: () => {} });
    };
  },

  // Note de référence puis note mystère : la retrouver sur la portée.
  entendre(exo, a) {
    const pool = exo.pool.slice().sort((u, v) => u.p - v.p);
    const ref = pool[0];
    const autres = pool.filter(n => n.p !== ref.p);
    const mystere = exo.cible.p !== ref.p ? exo.cible : auHasard(autres);
    let choix = melanger(autres).slice(0, 3);
    if (!choix.some(n => n.p === mystere.p)) choix[0] = mystere;
    choix = choix.sort((u, v) => u.p - v.p);
    a.consigne('Voici le ' + nomNote(ref.p, ref.a) + ', puis la note mystère. Laquelle est-ce ?');
    const svg = nouvellePortee(a.zone);
    const coul = ['#3c3c3c', '#e5484d', '#0090ff', '#30a46c'];
    const pos = dessinerNotesSimples(svg, [{ p: ref.p, a: ref.a, d: 2 }].concat(choix.map(n => ({ p: n.p, a: n.a, d: 2 }))), { largeurMin: 360, couleurs: coul });
    const t = svgEl('text', { x: pos.xs[0], y: 236, class: 'nom', fill: '#3c3c3c' }); t.textContent = 'Réf. ' + nomNote(ref.p, ref.a); svg.appendChild(t);
    const ecouter = () => { assurerAudio(); chargerInstrument(reglages.instrument).then(() => jouerSuite([ref, mystere], 60, 2)); };
    ecouter();
    const l = el('div', 'ligne centre'); l.appendChild(bouton('🔊 Réécouter', 'bleu', ecouter)); a.zone.appendChild(l);
    const emojis = ['🔴', '🔵', '🟢'];
    grilleChoix(a.zone, choix.map((n, i) => emojis[i] + ' Note ' + (i + 1)), (i, b) => {
      if (choix[i].p === mystere.p) { b.classList.add('juste'); a.repondre(true, { correction: 'C’était le ' + nomNote(mystere.p, mystere.a) + '.' }); }
      else { b.classList.add('faux'); a.repondre(false, { indice: 'La note mystère est ' + (mystere.p > choix[i].p ? 'plus aiguë ⬆' : 'plus grave ⬇') + ' que celle-ci.', correction: 'C’était le ' + nomNote(mystere.p, mystere.a) + '.', correctionCourte: nomNote(mystere.p, mystere.a), reessayer: () => {} }); }
    });
  },

  // Nom d’une note altérée (dièse, bémol) ou naturelle.
  alter(exo, a) {
    const n = exo.cible;
    a.consigne('Quelle est cette note ?');
    dessinerNotesSimples(nouvellePortee(a.zone), [{ p: n.p, a: n.a, d: 2 }], { largeurMin: 260 });
    const libelles = [nomNote(n.p, 0), nomNote(n.p, 1), nomNote(n.p, -1)];
    const bonne = n.a === 0 ? 0 : (n.a > 0 ? 1 : 2);
    grilleChoix(a.zone, libelles, (i, b) => {
      ecouterNote({ p: n.p, a: [0, 1, -1][i] }, 0.6);
      if (i === bonne) { b.classList.add('juste'); a.repondre(true); }
      else { b.classList.add('faux'); a.repondre(false, { indice: 'Regarde le petit signe juste avant la note (ou son absence).', correction: 'C’était ' + nomNote(n.p, n.a) + '.', correctionCourte: nomNote(n.p, n.a), reessayer: () => {} }); }
    });
  },

  // Lire une suite de notes : glisser chaque nom dans la case sous sa note.
  suite(exo, a) {
    const lg = exo.p.long || 3;
    const notes = [];
    for (let i = 0; i < lg; i++) notes.push(auHasard(exo.pool, notes[i - 1]));
    a.consigne('Glisse chaque nom sous sa note');
    const svg = nouvellePortee(a.zone);
    dessinerNotesSimples(svg, notes.map(n => ({ p: n.p, a: n.a, d: 2 })), { largeurMin: 320, espacement: 74 });
    const cases = el('div', 'cases');
    const valeurs = new Array(lg).fill(null);
    const boitesCases = notes.map((n, i) => { const c = el('div', 'case', '?'); c.dataset.i = i; c.setAttribute('role', 'button'); c.tabIndex = 0; cases.appendChild(c); return c; });
    a.zone.appendChild(cases);
    // Tuiles : les bons noms + un intrus si possible
    const bons = notes.map(n => nomNote(n.p, n.a));
    const intrus = NOMS.filter(x => !bons.includes(x));
    const tuiles = melanger(bons.concat(intrus.length ? [auHasard(intrus)] : []));
    const zoneTuiles = el('div', 'choix');
    let choisie = null;
    const boutonsTuiles = tuiles.map(nom => {
      const b = bouton(nom, 'blanc tuile-nom', null);
      zoneTuiles.appendChild(b);
      rendreGlissable(b, nom, (x, y) => {
        const cible = document.elementFromPoint(x, y);
        const c = cible && cible.closest && cible.closest('.case');
        if (c && cases.contains(c)) poser(b, Number(c.dataset.i));
      }, () => { choisie = choisie === b ? null : b; boutonsTuiles.forEach(t => t.classList.toggle('choisie', t === choisie)); });
      return b;
    });
    a.zone.appendChild(zoneTuiles);
    const verif = bouton('Vérifier', 'large', () => verifier());
    verif.dataset.principal = '1';
    verif.disabled = true;
    a.zone.appendChild(verif);
    // Place une tuile dans une case (la tuile déjà présente revient dans la réserve)
    const poser = (b, i) => {
      if (valeurs[i]) valeurs[i].tuile.classList.remove('masque');
      valeurs[i] = { nom: b.textContent, tuile: b };
      b.classList.add('masque'); b.classList.remove('choisie'); choisie = null;
      boitesCases[i].textContent = b.textContent;
      boitesCases[i].className = 'case pleine';
      ecouterNote(noteDuNom(b.textContent, notes[i].p), 0.4);
      verif.disabled = valeurs.some(v => !v);
    };
    boitesCases.forEach((c, i) => {
      const action = () => {
        if (choisie) { poser(choisie, i); return; }
        if (valeurs[i]) { valeurs[i].tuile.classList.remove('masque'); valeurs[i] = null; c.textContent = '?'; c.className = 'case'; verif.disabled = true; }
      };
      c.addEventListener('click', action);
      c.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); action(); } });
    });
    const verifier = () => {
      let fautes = 0;
      valeurs.forEach((v, i) => { const ok = v.nom === bons[i]; if (!ok) fautes++; boitesCases[i].className = 'case ' + (ok ? 'ok' : 'ko'); });
      jouerSuite(notes, 100);
      if (!fautes) { a.repondre(true); return; }
      a.repondre(false, {
        indice: 'Les cases rouges sont fausses : corrige-les.',
        correction: 'Il fallait : ' + bons.join(' – ') + '.',
        correctionCourte: bons.join(' '),
        reessayer: () => valeurs.forEach((v, i) => { if (v.nom !== bons[i]) { v.tuile.classList.remove('masque'); valeurs[i] = null; boitesCases[i].textContent = '?'; boitesCases[i].className = 'case'; verif.disabled = true; } })
      });
    };
  },

  // Dire le nom de la note à voix haute (écoute continue, les autres mots sont ignorés).
  voix(exo, a) {
    const n = exo.cible;
    a.consigne('Dis le nom de cette note 🎤');
    dessinerNotesSimples(nouvellePortee(a.zone), [{ p: n.p, a: n.a, d: 2 }], { largeurMin: 260 });
    const etat = el('p', 'entendu', '');
    a.zone.appendChild(etat);
    const repli = el('div', 'ligne centre');
    let fini = false;
    const verifierNote = (rang, alt) => {
      if (fini) return;
      const bon = rang === ((n.p % 7) + 7) % 7 && (alt || 0) === (n.a || 0);
      const dite = NOMS[rang] + (SYMBOLE_ALT[String(alt || 0)] || '');
      colorer(etat, 'J’ai entendu : « ' + dite + ' »');
      ecouterNote(bon ? n : noteDuNom(dite, n.p), 0.6);
      if (bon) { fini = true; a.repondre(true); return; }
      a.repondre(false, { indice: 'J’ai entendu ' + NOMS[rang] + '. Regarde bien, puis redis-le.', correction: 'C’était ' + nomRepere(n.p, n.a) + '.', correctionCourte: nomNote(n.p, n.a), reessayer: () => { etat.textContent = 'Je t’écoute…'; } });
      if (exo.essais >= 2 || a.defi) fini = true;
    };
    // Repli : répondre avec des boutons (pas de micro, ou navigateur incompatible)
    const boutons = () => {
      vider(repli);
      grilleChoix(a.zone, NOMS, (i, b) => { if (i === ((n.p % 7) + 7) % 7) b.classList.add('juste'); else b.classList.add('faux'); verifierNote(i, n.a); });
    };
    repli.appendChild(bouton('⌨️ Répondre avec les boutons', 'blanc petit', boutons));
    a.zone.appendChild(repli);
    session.surVoix = (note) => verifierNote(note.rang, note.a);
    if (!voixDisponible()) { etat.textContent = 'La reconnaissance vocale n’est pas disponible ici : utilise les boutons.'; boutons(); return; }
    if (session.ecoute && session.ecoute.actif) { etat.textContent = '🎤 Je t’écoute…'; return; }
    etat.textContent = 'Autorise le micro, puis parle 🎤';
    session.ecoute = new EcouteVocale((note) => { if (session && session.surVoix) session.surVoix(note); }, (e) => {
      if (e === 'ecoute' || e === 'relance') etat.textContent = '🎤 Je t’écoute…';
      if (e === 'parle') etat.textContent = '👂 Je t’entends…';
      if (e === 'micro') { etat.textContent = 'Micro occupé : utilise les boutons.'; boutons(); }
      if (e === 'refus') { etat.textContent = 'Micro refusé : utilise les boutons.'; boutons(); }
      if (e === 'reseau') etat.textContent = 'Pas de connexion pour la voix : utilise les boutons.';
    });
    session.ecoute.demarrer().catch(err => { etat.textContent = err.message; boutons(); });
  },

  // Jouer la note au saxophone (micro).
  sax(exo, a) {
    const n = exo.cible;
    const midiCible = midiDuPas(n.p, n.a);
    a.consigne('Joue cette note au saxophone 🎷');
    dessinerNotesSimples(nouvellePortee(a.zone), [{ p: n.p, a: n.a, d: 4 }], { largeurMin: 260 });
    const aff = creerAccordeur(a.zone, midiCible);
    const l = el('div', 'ligne centre');
    l.appendChild(bouton('🔊 Écouter la note', 'bleu petit', () => ecouterNote(n, 1.2)));
    l.appendChild(bouton('Passer (pas de sax)', 'blanc petit', () => { fini = true; arreterMicro(); suivantSansErreur(); }));
    a.zone.appendChild(l);
    let fini = false, tenue = 0, fausseDepuis = 0;
    const surSon = (info) => {
      if (fini) return;
      aff.maj(info);
      if (!info.stable || info.midiEcrit === null) { tenue = 0; return; }
      if (info.midiEcrit === midiCible) {
        tenue++;
        if (tenue >= 3) { fini = true; arreterMicro(); a.repondre(true, { correction: 'C’était bien le ' + nomNote(n.p, n.a) + ' !' }); }
        return;
      }
      tenue = 0;
      if (!fausseDepuis) fausseDepuis = Date.now();
      if (Date.now() - fausseDepuis > 1300) {
        fausseDepuis = 0;
        const jouee = noteDuMidi(info.midiEcrit);
        const memeNom = (info.midiEcrit - midiCible) % 12 === 0;
        aff.message(memeNom ? 'Bon nom, mais pas la bonne octave (clé d’octave ?)' : 'Tu joues ' + nomNote(jouee.p, jouee.a) + ' : il faut ' + nomNote(n.p, n.a) + (info.midiEcrit > midiCible ? ' (plus grave ⬇)' : ' (plus aigu ⬆)'));
      }
    };
    if (micro.actif) micro.rappel = surSon;
    else demarrerMicro(surSon).catch(err => { aff.message('Micro indisponible : ' + (err.message || 'autorise le micro') + '.'); });
  },

  // Dictée : écouter quelques notes et les retrouver dans l’ordre avec les pavés de couleur.
  dictee(exo, a) {
    const lg = exo.p.long || 3;
    const notes = [];
    for (let i = 0; i < lg; i++) notes.push(auHasard(exo.pool, notes[i - 1]));
    a.consigne('Écoute, puis retrouve les ' + lg + ' notes dans l’ordre');
    const svg = nouvellePortee(a.zone);
    const trouvees = [];
    const dessiner = () => dessinerNotesSimples(svg, notes.map((n, i) => i < trouvees.length ? { p: n.p, a: n.a, d: 2 } : { p: 34, d: 2, opacite: 0 }), { largeurMin: 320, couleurs: notes.map(() => '#58a700') });
    dessiner();
    const ecouter = () => { assurerAudio(); chargerInstrument(reglages.instrument).then(() => jouerSuite(notes, 76)); };
    ecouter();
    const l = el('div', 'ligne centre'); l.appendChild(bouton('🔊 Réécouter', 'bleu', ecouter)); a.zone.appendChild(l);
    const paves = creerPaves(a.zone, exo.pool, (n, pave) => {
      if (trouvees.length >= lg) return;
      const attendue = notes[trouvees.length];
      if (n.p === attendue.p && n.a === attendue.a) {
        trouvees.push(n); fautesIci = 0; dessiner();
        if (trouvees.length === lg) { setTimeout(() => jouerSuite(notes, 100), 400); a.repondre(true); }
      } else {
        pave.classList.remove('secoue'); void pave.offsetWidth; pave.classList.add('secoue');
        fautesIci++;
        if (exo.essais === 0) session.erreurs++;
        exo.essais++;
        sonOups();
        // Après 2 erreurs sur la même note, on montre le bon pavé
        if (fautesIci >= 2) paves.forEach(p => p.classList.toggle('indice', p._note.p === attendue.p && p._note.a === attendue.a));
        if (a.defi) a.repondre(false, { correction: nomNote(attendue.p, attendue.a) });
      }
    });
    let fautesIci = 0;
  }
};

// Passe à l’exercice suivant sans compter d’erreur (élève sans saxophone).
function suivantSansErreur() {
  if (!session) return;
  if (session.mode === 'defi') { afficherExo(); return; }
  suivant();
}

/* ===== SECTION : Composants partagés (pavés, accordeur, glisser-déposer) ===== */

// Crée des pavés de couleur pour une liste de notes ; chaque appui joue la note.
function creerPaves(zone, notes, surAppui) {
  const boite = el('div', 'paves');
  const tri = [];
  notes.forEach(n => { if (!tri.some(t => t.p === n.p && t.a === n.a)) tri.push(n); });
  tri.sort((u, v) => midiDuPas(u.p, u.a) - midiDuPas(v.p, v.a));
  const noms = tri.map(n => nomNote(n.p, n.a));
  const paves = tri.map((n, i) => {
    const double = noms.filter(x => x === noms[i]).length > 1;
    const lib = noms[i] + (double && n.p >= 35 ? '↑' : '');
    const b = el('button', 'pave n' + (((n.p % 7) + 7) % 7), lib);
    b.type = 'button'; b._note = n;
    b.setAttribute('aria-label', nomRepere(n.p, n.a));
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); assurerAudio(); jouerNote(midiDuPas(n.p, n.a), 0.5); surAppui(n, b); });
    b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); jouerNote(midiDuPas(n.p, n.a), 0.5); surAppui(n, b); } });
    boite.appendChild(b);
    return b;
  });
  zone.appendChild(boite);
  return paves;
}

// Crée l’accordeur visuel ; renvoie {maj(info), message(t)}.
// Une jauge horizontale porte le nom des notes : plus le son joué est grave, plus la barre reste à gauche ;
// plus il est aigu, plus elle va vers la droite. La note à atteindre (cible, numéro MIDI écrit) est marquée en vert.
function creerAccordeur(zone, cible) {
  const ETENDUE = 6;   // demi-tons affichés de chaque côté du centre
  const boite = el('div', 'accordeur');
  const haut = el('div', 'accordeur-haut');
  const etat = el('span', 'micro-actif', 'Micro actif');
  const nom = el('span', 'note-jouee', '…');
  haut.appendChild(etat); haut.appendChild(nom);
  const jauge = el('div', 'jauge');
  const piste = el('div', 'jauge-piste');
  const rempli = el('div', 'jauge-rempli');
  const point = el('div', 'jauge-point');
  piste.appendChild(rempli);
  const graduations = el('div', 'jauge-graduations');
  jauge.appendChild(piste); jauge.appendChild(graduations);
  piste.appendChild(point);
  const msg = el('p', 'entendu', 'Joue une note longue et régulière.');
  const niveau = el('div', 'niveau-son'); const nv = el('div'); const seuilTrait = el('span', 'seuil'); niveau.appendChild(nv); niveau.appendChild(seuilTrait);
  [haut, jauge, msg, niveau].forEach(x => boite.appendChild(x));
  zone.appendChild(boite);
  let centre = cible || 67;
  // Dessine les graduations : un trait par demi-ton, le nom sous chaque note naturelle, la cible en vert
  const graduer = () => {
    vider(graduations);
    for (let m = centre - ETENDUE; m <= centre + ETENDUE; m++) {
      const n = noteDuMidi(m);
      const x = 100 * (m - centre + ETENDUE) / (2 * ETENDUE);
      const t = el('span', 'grad' + (n.a ? ' diese' : '') + (m === cible ? ' cible' : ''), n.a ? '' : NOMS[((n.p % 7) + 7) % 7]);
      t.style.left = x + '%';
      if (!n.a && m !== cible) t.style.color = COULEURS_NOTES[((n.p % 7) + 7) % 7];
      graduations.appendChild(t);
    }
    piste.querySelectorAll('.repere-cible').forEach(x => x.remove());
    if (cible) { const c = el('div', 'repere-cible'); c.style.left = (100 * (cible - centre + ETENDUE) / (2 * ETENDUE)) + '%'; piste.appendChild(c); }
  };
  graduer();
  const textes = { calibrage: 'Chut… je mesure le bruit de la pièce.', rien: 'Je n’entends rien : rapproche-toi du micro (ou monte la sensibilité dans les réglages).', bruit: 'J’entends du bruit, pas une note nette.' };
  return {
    maj(info) {
      nv.style.width = Math.min(100, info.volume * 900) + '%';
      seuilTrait.style.left = Math.min(100, (info.seuil || 0) * 900) + '%';
      if (info.continu === null || info.continu === undefined) {
        point.style.opacity = 0.25;
        if (textes[info.etat]) msg.textContent = textes[info.etat];
        return;
      }
      // Sans cible (sax libre), la jauge se recentre sur la note jouée
      if (!cible && Math.abs(info.continu - centre) > ETENDUE - 1) { centre = Math.round(info.continu); graduer(); }
      const x = Math.max(0, Math.min(100, 100 * (info.continu - centre + ETENDUE) / (2 * ETENDUE)));
      point.style.opacity = 1;
      point.style.left = x + '%';
      rempli.style.width = x + '%';
      const n = noteDuMidi(info.midiEcrit);
      nom.textContent = nomRepere(n.p, n.a);
      nom.style.color = COULEURS_NOTES[((n.p % 7) + 7) % 7];
      const ecart = cible ? info.continu - cible : info.cents / 100;
      const couleur = Math.abs(ecart) <= 0.25 ? '#58a700' : (Math.abs(ecart) <= 1.2 ? '#ff9600' : '#ea2b2b');
      rempli.style.background = couleur; point.style.background = couleur;
      if (cible) msg.textContent = Math.abs(ecart) <= 0.3 ? '✔ C’est la bonne note, tiens-la !' : (ecart < 0 ? '⬆ Plus aigu : monte vers la droite' : '⬇ Plus grave : redescends vers la gauche');
      else msg.textContent = Math.abs(info.cents) <= 12 ? '✔ Juste' : (info.cents < 0 ? 'Un peu bas ⬆' : 'Un peu haut ⬇');
    },
    message(t) { msg.textContent = t; },
    // Change la note à atteindre (suivi d’un morceau)
    viser(m) { cible = m; centre = m; graduer(); }
  };
}

// Rend un bouton déplaçable au doigt ou à la souris. Le « fantôme » est décalé au-dessus du doigt,
// du côté opposé à la main de l’élève, pour rester visible. surDepot(x, y) reçoit la position du fantôme.
function rendreGlissable(bouton, texte, surDepot, surToucher) {
  let fantome = null, depart = null, deplace = false;
  const position = (e) => {
    const tactile = e.pointerType === 'touch';
    const dx = tactile ? (reglages.main === 'gauche' ? DECALAGE_FANTOME_X : -DECALAGE_FANTOME_X) : 0;
    return { x: e.clientX + dx, y: e.clientY - (tactile ? DECALAGE_FANTOME_Y : 0) };
  };
  bouton.addEventListener('pointerdown', (e) => {
    depart = { x: e.clientX, y: e.clientY }; deplace = false;
    bouton.setPointerCapture(e.pointerId);
  });
  bouton.addEventListener('pointermove', (e) => {
    if (!depart) return;
    if (!deplace && Math.hypot(e.clientX - depart.x, e.clientY - depart.y) > 8) {
      deplace = true;
      fantome = el('div', 'fantome', texte);
      document.body.appendChild(fantome);
    }
    if (deplace) {
      const p = position(e);
      fantome.style.left = p.x + 'px'; fantome.style.top = p.y + 'px';
      document.querySelectorAll('.case.visee').forEach(c => c.classList.remove('visee'));
      fantome.style.display = 'none';
      const sous = document.elementFromPoint(p.x, p.y);
      fantome.style.display = '';
      const c = sous && sous.closest && sous.closest('.case');
      if (c) c.classList.add('visee');
    }
  });
  const fin = (e, annule) => {
    if (!depart) return;
    document.querySelectorAll('.case.visee').forEach(c => c.classList.remove('visee'));
    if (deplace && fantome) {
      const p = position(e);
      fantome.remove(); fantome = null;
      if (!annule) surDepot(p.x, p.y);
    } else if (!annule && surToucher) surToucher();
    depart = null; deplace = false;
  };
  bouton.addEventListener('pointerup', (e) => fin(e, false));
  bouton.addEventListener('pointercancel', (e) => fin(e, true));
  // Clavier (Entrée / Espace) : même effet qu’un toucher
  bouton.addEventListener('click', (e) => { if (e.detail === 0 && surToucher) surToucher(); });
}
