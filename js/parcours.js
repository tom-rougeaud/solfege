/*
 * Projet : Solfax  ·  Version : 2.1.0  ·  Date : 17/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.5 (Anthropic)
 *
 * Module : parcours (chapitres → sous-chapitres → leçons), tutos, résultats, défis chrono.
 */

/* ===== SECTION : Contenu ===== */

let CONTENU = { chapitres: [], morceaux: [] };
// Toutes les leçons à plat, dans l’ordre du parcours : {lecon, chapitre, sous, index}
let LECONS = [];

// Lit le contenu pédagogique (bloc JSON de la page) et prépare la liste des leçons.
function chargerContenu() {
  CONTENU = JSON.parse(document.getElementById('contenu').textContent);
  LECONS = [];
  CONTENU.chapitres.forEach(ch => ch.sous.forEach(sc => sc.lecons.forEach(l => LECONS.push({ lecon: l, chapitre: ch, sous: sc, index: LECONS.length }))));
}

// Étoiles obtenues à une leçon (0 si jamais réussie).
function etoilesDe(id) { return progres.lecons[id] ? progres.lecons[id].etoiles : 0; }

// Une leçon est ouverte si la précédente est réussie (ou si tout est débloqué dans les réglages).
function leconOuverte(i) {
  return reglages.toutDebloquer || i === 0 || etoilesDe(LECONS[i - 1].lecon.id) > 0;
}

// Première leçon pas encore réussie (pour le bouton « Continuer »).
function prochaineLecon() {
  const i = LECONS.findIndex(x => etoilesDe(x.lecon.id) === 0);
  return i < 0 ? LECONS.length - 1 : i;
}

// Notes déjà rencontrées dans les leçons réussies (pour les défis libres).
function notesConnues() {
  const s = new Set();
  LECONS.forEach(x => {
    if (etoilesDe(x.lecon.id) === 0) return;
    (x.lecon.exos || []).forEach(([t, p]) => (p.notes || []).forEach(n => { if (!/[#b]\d$/.test(n)) s.add(n); }));
  });
  const liste = Array.from(s);
  return liste.length >= 3 ? liste : ['sol4', 'la4', 'si4'];
}

/* ===== SECTION : Carte du parcours ===== */

let chapitreOuvert = null;

// Parcours en deux niveaux pour éviter de longues pages : la grille des chapitres, puis les leçons d’un chapitre.
function afficherParcours() {
  const carte = document.getElementById('carte-parcours');
  vider(carte);
  const actuelle = prochaineLecon();
  if (chapitreOuvert === null) {
    const grille = el('div', 'grille-chapitres');
    CONTENU.chapitres.forEach((ch, ic) => {
      const lecons = ch.sous.flatMap(sc => sc.lecons);
      const faites = lecons.filter(l => etoilesDe(l.id) > 0).length;
      const etoiles = lecons.reduce((t, l) => t + etoilesDe(l.id), 0);
      const premier = LECONS.findIndex(x => x.chapitre === ch);
      const ouvert = leconOuverte(premier);
      const b = el('button', 'carte-chapitre' + (ouvert ? '' : ' verrou') + (LECONS[actuelle].chapitre === ch ? ' actuel' : ''));
      b.type = 'button';
      b.style.setProperty('--c', ch.couleur[0]); b.style.setProperty('--cf', ch.couleur[1]);
      b.appendChild(el('span', 'emoji', ouvert ? ch.emoji : '🔒'));
      b.appendChild(el('b', '', ch.titre));
      const barre = el('span', 'mini-barre'); const r = el('span'); r.style.width = (100 * faites / lecons.length) + '%'; barre.appendChild(r);
      b.appendChild(barre);
      b.appendChild(el('small', '', faites + '/' + lecons.length + ' · ★ ' + etoiles));
      b.setAttribute('aria-label', 'Chapitre ' + (ic + 1) + ' : ' + ch.titre + ', ' + faites + ' leçons sur ' + lecons.length);
      b.addEventListener('click', () => { if (!ouvert) { toast('🔒 Termine d’abord le chapitre précédent.'); return; } chapitreOuvert = ic; afficherParcours(); });
      grille.appendChild(b);
    });
    carte.appendChild(grille);
    return;
  }
  const ch = CONTENU.chapitres[chapitreOuvert];
  const bandeau = el('div', 'chapitre');
  bandeau.style.setProperty('--c', ch.couleur[0]); bandeau.style.setProperty('--cf', ch.couleur[1]);
  const retourCh = bouton('← Chapitres', 'blanc petit', () => { chapitreOuvert = null; afficherParcours(); });
  bandeau.appendChild(retourCh);
  bandeau.appendChild(el('h3', '', ch.emoji + ' ' + ch.titre));
  bandeau.appendChild(el('p', '', ch.resume));
  carte.appendChild(bandeau);
  ch.sous.forEach(sc => {
    const ligne = el('div', 'rangee-lecons');
    ligne.appendChild(el('div', 'sous-chapitre', sc.titre));
    const noeuds = el('div', 'noeuds');
    sc.lecons.forEach(l => {
      const i = LECONS.findIndex(x => x.lecon === l);
      const ouverte = leconOuverte(i);
      const bloc = el('div', 'noeud-bloc');
      const n = el('button', 'noeud' + (ouverte ? '' : ' verrou') + (i === actuelle ? ' actuel' : ''), ouverte ? l.emoji : '🔒');
      n.type = 'button';
      n.style.setProperty('--c', l.defi ? '#ffc800' : ch.couleur[0]);
      n.style.setProperty('--cf', l.defi ? '#e0a800' : ch.couleur[1]);
      n.setAttribute('aria-label', l.titre + (ouverte ? '' : ' (verrouillée)') + ', ' + etoilesDe(l.id) + ' étoiles sur 3');
      n.addEventListener('click', () => { if (!ouverte) { toast('🔒 Réussis d’abord la leçon précédente.'); return; } ouvrirLecon(i); });
      bloc.appendChild(n);
      bloc.appendChild(etoilesHtml(etoilesDe(l.id)));
      bloc.appendChild(el('small', '', l.titre));
      noeuds.appendChild(bloc);
    });
    ligne.appendChild(noeuds);
    carte.appendChild(ligne);
  });
}

// Petites étoiles (★ pleines et vides).
function etoilesHtml(n, classe) {
  const s = el('div', classe || 'etoiles');
  for (let k = 0; k < 3; k++) s.appendChild(el('span', k < n ? '' : 'vide', '★'));
  s.setAttribute('aria-hidden', 'true');
  return s;
}

/* ===== SECTION : Tuto d’une leçon ===== */

let leconEnCours = null;

// Ouvre le tuto (ou la présentation du défi) d’une leçon.
function ouvrirLecon(i) {
  leconEnCours = LECONS[i];
  chapitreOuvert = CONTENU.chapitres.indexOf(leconEnCours.chapitre);
  const l = leconEnCours.lecon;
  montrerVue('tuto');
  document.getElementById('tuto-titre').textContent = l.emoji + ' ' + l.titre;
  const ul = document.getElementById('tuto-lignes');
  vider(ul);
  const portee = document.getElementById('tuto-portee');
  const repere = document.getElementById('tuto-repere');
  const btnEcouter = document.getElementById('btn-tuto-ecouter');
  portee.classList.add('masque'); repere.classList.add('masque'); btnEcouter.classList.add('masque');
  vider(portee);
  let texteLu = l.titre + '. ';
  if (l.defi) {
    const d = l.defi;
    [avecPrenom('C’est l’heure du défi {p} ! 🏆'), 'Trouve au moins ' + d.objectif + ' bonnes réponses en ' + d.duree + ' secondes.', 'Plus tu vas vite, plus tu gagnes d’étoiles. Une erreur fait perdre un peu de temps.']
      .forEach(t => { ul.appendChild(colorer(el('li'), t)); texteLu += t + ' '; });
  } else {
    const t = l.tuto || { lignes: [] };
    t.lignes.forEach(x => { ul.appendChild(colorer(el('li'), x)); texteLu += x + ' '; });
    if (t.repere) { colorer(repere, t.repere); repere.classList.remove('masque'); texteLu += 'Repère : ' + t.repere; }
    const svg = svgEl('svg', { class: 'portee', role: 'img', 'aria-label': 'Exemple sur la portée' });
    if (t.montrer) {
      const notes = t.montrer.map(lireNote);
      dessinerNotesSimples(svg, notes.map(n => ({ p: n.p, a: n.a, d: 2 })), { noms: true, largeurMin: 300, espacement: 56 });
      btnEcouter.onclick = () => { assurerAudio(); chargerInstrument(reglages.instrument).then(() => jouerSuite(notes, 90)); };
      portee.appendChild(svg); portee.classList.remove('masque'); btnEcouter.classList.remove('masque');
    } else if (t.rythme || t.silences) {
      const liste = t.rythme ? t.rythme.map(d => ({ p: 34, d: d })) : t.silences.map(d => ({ silence: true, d: d }));
      dessinerNotesSimples(svg, liste, { largeurMin: 300, espacement: 70 });
      const legende = el('div', 'ligne centre');
      liste.forEach(x => legende.appendChild(el('span', 'puce', (t.rythme ? infoDuree(x.d).nom : infoDuree(x.d).silence) + ' = ' + infoDuree(x.d).temps)));
      portee.appendChild(svg); portee.appendChild(legende); portee.classList.remove('masque');
      if (t.rythme) {
        btnEcouter.onclick = () => {
          const c = assurerAudio(); if (!c) return;
          chargerInstrument(reglages.instrument).then(() => {
            let pos = 0; const t0 = ctxAudio.currentTime + 0.1, spc = secondes(1, TEMPO_EXO);
            liste.forEach(x => { jouerNote(midiDuPas(34), x.d * spc * 0.9, t0 + pos * spc); pos += x.d; });
            for (let k = 0; k < pos; k += 2) clic(t0 + k * spc, k === 0);
          });
        };
        btnEcouter.classList.remove('masque');
      }
    }
  }
  document.getElementById('btn-tuto-lire').onclick = () => lireVoix('tuto-' + l.id, texteLu);
  document.getElementById('btn-tuto-go').onclick = () => lancerLecon();
}

// Lance les exercices (ou le défi) de la leçon ouverte.
function lancerLecon() {
  if (!leconEnCours) return;
  assurerAudio();
  chargerInstrument(reglages.instrument);
  const l = leconEnCours.lecon;
  if (l.defi) {
    demarrerSession({ mode: 'defi', base: l.defi.base, params: l.defi, duree: l.defi.duree, objectif: l.defi.objectif, cleRecord: l.id, leconId: l.id });
  } else {
    demarrerSession({ mode: 'lecon', file: preparerFile(l), leconId: l.id });
  }
}

/* ===== SECTION : Fin de leçon et de défi ===== */

// Termine la session : étoiles, XP, record, puis écran de résultat.
function finirSession() {
  if (!session || session.termine) return;
  session.termine = true;
  arreterTout();
  document.body.classList.remove('plein-jeu');
  const s = session;
  let etoiles = 0, xp = 0, titre = '', lignes = [], nouveauRecord = false;
  if (s.mode === 'lecon') {
    etoiles = s.erreurs === 0 ? 3 : (s.erreurs <= 2 ? 2 : 1);
    xp = 10 + etoiles * 2;
    titre = etoiles === 3 ? avecPrenom('PARFAIT {p} !') : avecPrenom('LEÇON TERMINÉE {p} !');
    if (s.aReprendre) lignes.push('🔁 ' + s.aReprendre + ' erreur(s) reprise(s) en fin de leçon.');
  } else {
    const obj = s.objectif || 0;
    const ancien = progres.records[s.cleRecord] || 0;
    nouveauRecord = s.bons > ancien;
    if (nouveauRecord) progres.records[s.cleRecord] = s.bons;
    etoiles = obj ? (s.bons >= obj + 6 ? 3 : (s.bons >= obj + 3 ? 2 : (s.bons >= obj ? 1 : 0))) : (s.bons >= 15 ? 3 : (s.bons >= 10 ? 2 : (s.bons >= 5 ? 1 : 0)));
    xp = Math.max(2, s.bons);
    titre = etoiles ? avecPrenom('DÉFI RÉUSSI {p} !') : accord('TU Y ES PRESQUE, CHAMPION !', 'TU Y ES PRESQUE, CHAMPIONNE !', 'TU Y ES PRESQUE !');
    if (obj && !etoiles) lignes.push('Il fallait ' + obj + ' bonnes réponses. Tu peux réessayer !');
    if (nouveauRecord) lignes.push('🏅 Nouveau record : ' + s.bons + ' !');
    else if (ancien) lignes.push('Ton record : ' + ancien);
  }
  if (s.leconId && etoiles > 0) {
    const avant = progres.lecons[s.leconId];
    progres.lecons[s.leconId] = { etoiles: Math.max(etoiles, avant ? avant.etoiles : 0), fois: (avant ? avant.fois : 0) + 1 };
  }
  ajouterXp(xp);
  afficherFin(s, etoiles, xp, titre, lignes);
  session = null;
}

// Affiche l’écran de résultat avec la fanfare et les confettis.
function afficherFin(s, etoiles, xp, titre, lignes) {
  montrerVue('fin');
  const c = document.getElementById('fin-contenu');
  vider(c);
  const masc = svgEl('svg', { viewBox: '0 0 100 100', width: 110, height: 110, 'aria-hidden': 'true' });
  dessinerMascotte(masc, etoiles > 0 ? 'joie' : 'triste');
  c.appendChild(masc);
  c.appendChild(el('h2', '', titre));
  c.appendChild(etoilesHtml(etoiles, 'grosses-etoiles'));
  lignes.forEach(t => c.appendChild(el('p', '', t)));
  const stats = el('div', 'stats');
  const total = s.bons + s.erreurs;
  [[s.bons, 'bonnes réponses'], [total ? Math.round(100 * s.bons / total) + ' %' : '–', 'précision'], ['+' + xp, 'XP']].forEach(([v, t]) => {
    const b = el('div', 'stat'); b.appendChild(el('b', '', String(v))); b.appendChild(el('span', '', t)); stats.appendChild(b);
  });
  c.appendChild(stats);
  if (s.comboMax >= 3) c.appendChild(el('p', '', '🔥 Meilleure série : ' + s.comboMax + ' d’affilée'));
  const ligne = el('div', 'ligne centre');
  if (s.leconId) {
    const i = LECONS.findIndex(x => x.lecon.id === s.leconId);
    if (etoiles > 0 && i + 1 < LECONS.length) ligne.appendChild(bouton('▶ Leçon suivante', 'geant', () => ouvrirLecon(i + 1)));
    ligne.appendChild(bouton('↻ Refaire', 'blanc', () => ouvrirLecon(i)));
    ligne.appendChild(bouton('🗺️ Parcours', 'blanc', () => montrerVue('parcours')));
  } else {
    ligne.appendChild(bouton('↻ Rejouer', 'geant orange', () => demarrerSession(s.relance)));
    ligne.appendChild(bouton('⏱️ Défis', 'blanc', () => montrerVue('defis')));
  }
  const principal = ligne.querySelector('.btn'); if (principal) principal.dataset.principal = '1';
  c.appendChild(ligne);
  if (etoiles > 0) { sonFanfare(); confettis(); } else sonOups();
  // Après une réussite, on propose l’installation (une seule fois, au bon moment)
  if (etoiles > 0) setTimeout(proposerInstallation, 2500);
}

// Petite pluie de confettis (désactivée si l’élève préfère réduire les animations).
function confettis() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = el('canvas', 'confetti');
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  cv.width = innerWidth * ratio; cv.height = innerHeight * ratio;
  document.body.appendChild(cv);
  const g = cv.getContext('2d'); g.scale(ratio, ratio);
  const couleurs = ['#58cc02', '#1cb0f6', '#ff9600', '#ffc800', '#ce82ff', '#ff4b4b'];
  const bouts = Array.from({ length: 90 }, () => ({ x: Math.random() * innerWidth, y: -20 - Math.random() * innerHeight * 0.5, vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 3, r: Math.random() * 6, c: auHasard(couleurs), a: Math.random() * 6 }));
  let t0 = performance.now();
  const etape = (t) => {
    const dt = Math.min(3, (t - t0) / 16); t0 = t;
    g.clearRect(0, 0, innerWidth, innerHeight);
    let vivants = 0;
    bouts.forEach(b => {
      b.x += b.vx * dt; b.y += b.vy * dt; b.a += 0.1 * dt;
      if (b.y < innerHeight + 20) vivants++;
      g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.fillStyle = b.c; g.fillRect(-4, -2.5, 8, 5); g.restore();
    });
    if (vivants) requestAnimationFrame(etape); else cv.remove();
  };
  requestAnimationFrame(etape);
}

/* ===== SECTION : Défis chrono libres ===== */

const TYPES_DEFIS = [
  { base: 'nommer', emoji: '🔤', titre: 'Nomme les notes', texte: 'Touche le bon nom, le plus vite possible.' },
  { base: 'placer', emoji: '👆', titre: 'Place les notes', texte: 'Pose la note demandée sur la portée.' },
  { base: 'voix', emoji: '🗣️', titre: 'À voix haute', texte: 'Dis le nom de chaque note. Le micro t’écoute.' },
  { base: 'sax', emoji: '🎷', titre: 'Au saxophone', texte: 'Joue chaque note au sax.' },
  { base: 'valeur', emoji: '🥁', titre: 'Durées', texte: 'Noire, blanche, croche… combien de temps ?' },
  { base: 'hautbas', emoji: '👂', titre: 'Aigu ou grave', texte: 'Écoute deux notes et compare-les.' }
];
let dureeDefi = 60, notesDefi = 'connues';

// Affiche la page des défis chrono (choix de la durée, des notes, et records).
function afficherDefis() {
  const c = document.getElementById('defis-contenu');
  vider(c);
  c.appendChild(el('h2', '', 'DÉFIS CHRONO ⏱️'));
  c.appendChild(el('p', '', 'Un maximum de bonnes réponses avant la fin du temps. Bats ton record !'));
  const reglage = el('div', 'carte');
  const ligneDuree = el('div', 'ligne');
  ligneDuree.appendChild(el('b', '', 'Durée :'));
  [30, 60, 90].forEach(d => {
    const b = bouton(d + ' s', 'blanc petit', () => { dureeDefi = d; afficherDefis(); });
    b.setAttribute('aria-pressed', d === dureeDefi ? 'true' : 'false');
    ligneDuree.appendChild(b);
  });
  const ligneNotes = el('div', 'ligne');
  ligneNotes.appendChild(el('b', '', 'Notes :'));
  [['connues', 'Celles que je connais'], ['toutes', 'Toute la portée']].forEach(([v, t]) => {
    const b = bouton(t, 'blanc petit', () => { notesDefi = v; afficherDefis(); });
    b.setAttribute('aria-pressed', v === notesDefi ? 'true' : 'false');
    ligneNotes.appendChild(b);
  });
  reglage.appendChild(ligneDuree); reglage.appendChild(ligneNotes);
  c.appendChild(reglage);
  const toutes = ['do4', 're4', 'mi4', 'fa4', 'sol4', 'la4', 'si4', 'do5', 're5', 'mi5', 'fa5', 'sol5', 'la5', 'si5'];
  TYPES_DEFIS.forEach(t => {
    const cle = 'defi-' + t.base + '-' + dureeDefi + (['nommer', 'placer', 'voix', 'sax'].includes(t.base) ? '-' + notesDefi : '');
    const carte = el('div', 'carte morceau');
    carte.style.setProperty('--c', 'var(--orange)'); carte.style.setProperty('--cf', 'var(--orange-f)');
    carte.appendChild(el('span', 'rond', t.emoji));
    const txt = el('div');
    txt.appendChild(el('b', '', t.titre));
    txt.appendChild(el('small', '', t.texte + (progres.records[cle] ? ' · Record : ' + progres.records[cle] : '')));
    carte.appendChild(txt);
    const go = bouton('Go', 'orange petit', () => {
      const params = t.base === 'valeur' ? { valeurs: [1, 2, 3, 4, 6, 8] } : { notes: notesDefi === 'toutes' ? toutes : notesConnues(), choix: 'tous' };
      const spec = { mode: 'defi', base: t.base, params: params, duree: dureeDefi, cleRecord: cle };
      spec.relance = Object.assign({}, spec);
      assurerAudio(); chargerInstrument(reglages.instrument);
      demarrerSession(spec);
    });
    carte.appendChild(go);
    c.appendChild(carte);
  });
}
