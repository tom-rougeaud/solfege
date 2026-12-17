/*
 * Projet : Solfège Sax  ·  Module : Bac à sable (accords, altérations, déplacement, mesures)
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Haiku 5.5 (Anthropic)
 *
 * Ce module utilise les fonctions de index.html (dessinerNote, jouerNote, pasAuPoint…).
 */

/* ===== SECTION : Constantes du bac à sable ===== */

// Largeur d’une colonne (un temps), en pixels du viewBox
const SABLE_COLONNE = 56;
// Position de la première colonne, après la clé de sol
const SABLE_DEBUT_X = 130;
// Nombre de colonnes (temps) par mesure
const SABLE_PAR_MESURE = 4;
// Nombre maximal de mesures
const SABLE_MESURES_MAX = 8;
// Durée d’un appui pour déplacer une note (ms)
const SABLE_DELAI_DEPLACEMENT = 450;

/* ===== SECTION : État ===== */

// colonnes : une liste par temps ; chaque élément est une note {pas, alt, type}.
// Plusieurs notes dans une même colonne forment un accord.
const sable = {
  colonnes: [],
  mesures: 1,
  outil: 'noire',     // valeur donnée aux nouvelles notes
  altOutil: 0,        // altération des nouvelles notes : 1 = dièse, -1 = bémol, 0 = aucune
  gomme: false,       // vrai : un toucher efface la note
  selection: null,    // {k, pas} de la dernière note touchée
  appui: null,        // appui en cours sur une note : {k, pas, minuterie}
  deplacement: null   // déplacement en cours : {k, pas, apercu}
};

/* ===== SECTION : Géométrie et données ===== */

// Nombre total de colonnes selon le nombre de mesures.
function sableNbColonnes() {
  return sable.mesures * SABLE_PAR_MESURE;
}

// Largeur totale du dessin, en pixels du viewBox.
function sableLargeur() {
  return SABLE_DEBUT_X + sableNbColonnes() * SABLE_COLONNE + 40;
}

// Position horizontale du centre d’une colonne.
function sableX(k) {
  return SABLE_DEBUT_X + k * SABLE_COLONNE + SABLE_COLONNE / 2;
}

// Crée une liste vide pour chaque colonne qui manque (après ajout de mesure).
function sableAssurerColonnes() {
  while (sable.colonnes.length < sableNbColonnes()) sable.colonnes.push([]);
}

// Index d’une note de même hauteur dans une colonne, ou -1.
function sableIndexNote(k, pas) {
  const col = sable.colonnes[k] || [];
  return col.findIndex(n => n.pas === pas);
}

// Numéro MIDI réellement joué : hauteur de la note plus son altération.
function sableMidi(n) {
  return midiDuPas(n.pas) + n.alt;
}

// Nom lisible d’une note, avec son altération (ex. « fa♯4 »).
function sableNom(n) {
  return nomDuMidi(sableMidi(n));
}

// Colonne et hauteur touchées, ou null si le toucher est hors de la portée.
function sableCase(e) {
  const svg = document.getElementById('portee-sable');
  const r = svg.getBoundingClientRect();
  if (r.width === 0) return null;
  const xV = (e.clientX - r.left) * (sableLargeur() / r.width);
  const k = Math.floor((xV - SABLE_DEBUT_X) / SABLE_COLONNE);
  if (k < 0 || k >= sableNbColonnes()) return null;
  const pas = pasAuPoint(svg, e.clientX, e.clientY);
  return pas === null ? null : { k: k, pas: pas };
}

/* ===== SECTION : Dessin ===== */

// Redessine tout le bac à sable : portée élargie, barres de mesure, accords, altérations.
function sableRafraichir() {
  sableAssurerColonnes();
  const svg = document.getElementById('portee-sable');
  const W = sableLargeur();
  svg.setAttribute('viewBox', '0 0 ' + W + ' 220');
  svg.style.width = W + 'px';
  while (svg.firstChild) svg.removeChild(svg.firstChild);
  // Cinq lignes de la portée, sur toute la largeur
  for (let i = 0; i < 5; i++) {
    const y = Y_MI4 - i * 2 * ECART_PAS;
    svg.appendChild(creerSvg('line', { x1: 20, x2: W - 20, y1: y, y2: y, stroke: '#3c3c3c', 'stroke-width': 2 }));
  }
  const cle = creerSvg('text', { x: 24, y: 158, 'font-size': 92, fill: '#58a700' });
  cle.textContent = '\u{1D11E}';
  svg.appendChild(cle);
  // Barres de mesure ; la dernière est plus épaisse (fin du morceau)
  for (let m = 0; m <= sable.mesures; m++) {
    const x = SABLE_DEBUT_X + m * SABLE_PAR_MESURE * SABLE_COLONNE;
    svg.appendChild(creerSvg('line', { x1: x, x2: x, y1: yDuPas(38), y2: yDuPas(30), stroke: '#3c3c3c', 'stroke-width': m === sable.mesures ? 4 : 2 }));
  }
  // Notes et accords
  sable.colonnes.forEach((col, k) => {
    col.forEach(n => {
      const x = sableX(k);
      dessinerLignesSupplementaires(svg, x, n.pas);
      dessinerNote(svg, x, n.pas, n.type);
      if (n.alt) {
        const t = creerSvg('text', { x: x - 30, y: yDuPas(n.pas) + 9, 'font-size': 28, fill: '#3c3c3c' });
        t.textContent = n.alt > 0 ? '♯' : '♭';
        svg.appendChild(t);
      }
      // Cercle autour de la note sélectionnée
      if (sable.selection && sable.selection.k === k && sable.selection.pas === n.pas) {
        svg.appendChild(creerSvg('circle', { cx: x, cy: yDuPas(n.pas), r: 18, fill: 'none', stroke: '#1cb0f6', 'stroke-width': 2.5, 'stroke-dasharray': '5 4' }));
      }
    });
  });
  // Aperçu pendant un déplacement : note semi-transparente à la position visée
  if (sable.deplacement && sable.deplacement.apercu) {
    const p = sable.deplacement.apercu;
    dessinerNote(svg, sableX(p.k), p.pas, 'noire', true);
  }
  sableLegende();
}

// Affiche sous la portée les notes, avec leur mesure et leur temps.
function sableLegende() {
  const morceaux = [];
  sable.colonnes.forEach((col, k) => {
    if (col.length === 0) return;
    const noms = col.map(sableNom).join(' + ');
    morceaux.push('m' + (Math.floor(k / SABLE_PAR_MESURE) + 1) + ' t' + ((k % SABLE_PAR_MESURE) + 1) + ' : ' + noms);
  });
  document.getElementById('legende-sable').textContent = morceaux.length ? morceaux.join(' · ') : 'Portée vide : touche-la pour commencer !';
}

/* ===== SECTION : Toucher, appui long et déplacement ===== */

// Début du toucher : pose une note, efface (gomme), ou prépare un déplacement (appui long).
function sableDebut(e) {
  if (jeuEnCours) return;
  const p = sableCase(e);
  if (!p) return;
  const i = sableIndexNote(p.k, p.pas);
  if (sable.gomme) {
    if (i >= 0) { sable.colonnes[p.k].splice(i, 1); vibrer(); sableRafraichir(); }
    return;
  }
  // Case vide : on pose une note (ajoutée à l’accord si la colonne en a déjà)
  if (i < 0) {
    const n = { pas: p.pas, alt: sable.altOutil, type: sable.outil };
    sable.colonnes[p.k].push(n);
    sable.selection = { k: p.k, pas: p.pas };
    sableRafraichir();
    jouerNote(sableMidi(n), DUREES[n.type]);
    return;
  }
  // Note existante : appui court = changer la valeur ; appui long = la déplacer
  e.currentTarget.setPointerCapture(e.pointerId);
  sable.selection = { k: p.k, pas: p.pas };
  const appui = { k: p.k, pas: p.pas, minuterie: null };
  appui.minuterie = setTimeout(() => {
    appui.minuterie = null;
    sable.deplacement = { k: p.k, pas: p.pas, apercu: { k: p.k, pas: p.pas } };
    vibrer();
    sableRafraichir();
  }, SABLE_DELAI_DEPLACEMENT);
  sable.appui = appui;
}

// Pendant un déplacement : l’aperçu suit le doigt.
function sableDeplacer(e) {
  if (!sable.deplacement) return;
  sable.deplacement.apercu = sableCase(e);
  sableRafraichir();
}

// Fin du toucher : déplace la note, ou change sa valeur si c’était un appui court.
function sableFin(e) {
  const appui = sable.appui;
  if (!appui && !sable.deplacement) return;
  if (appui && appui.minuterie) clearTimeout(appui.minuterie);
  sable.appui = null;

  if (sable.deplacement) {
    const d = sable.deplacement;
    sable.deplacement = null;
    const cible = sableCase(e);
    const i = sableIndexNote(d.k, d.pas);
    // On ne déplace que vers une hauteur libre dans la colonne visée (pas de doublon dans un accord)
    const libre = cible && (sableIndexNote(cible.k, cible.pas) < 0 || (cible.k === d.k && cible.pas === d.pas));
    if (i >= 0 && libre) {
      const n = sable.colonnes[d.k][i];
      sable.colonnes[d.k].splice(i, 1);
      const nouvelle = { pas: cible.pas, alt: n.alt, type: n.type };
      sable.colonnes[cible.k].push(nouvelle);
      sable.selection = { k: cible.k, pas: cible.pas };
      jouerNote(sableMidi(nouvelle), DUREES[nouvelle.type]);
    }
    sableRafraichir();
    return;
  }

  // Appui court : la note change de valeur (noire → blanche → ronde → noire) et se joue
  const i = sableIndexNote(appui.k, appui.pas);
  if (i >= 0) {
    const n = sable.colonnes[appui.k][i];
    const suite = { noire: 'blanche', blanche: 'ronde', ronde: 'noire' };
    n.type = suite[n.type];
    jouerNote(sableMidi(n), DUREES[n.type]);
    sableRafraichir();
  }
}

// Annule un appui ou un déplacement si le doigt est retiré de façon inattendue.
function sableAnnuler() {
  if (sable.appui && sable.appui.minuterie) clearTimeout(sable.appui.minuterie);
  sable.appui = null;
  if (sable.deplacement) { sable.deplacement = null; sableRafraichir(); }
}

/* ===== SECTION : Outils (valeurs, altérations, mesures, gomme, lecture) ===== */

// Change la valeur de la note sélectionnée, et celle des prochaines notes.
function sableOutil(valeur) {
  sable.outil = valeur;
  const n = sableNoteSelectionnee();
  if (n) { n.type = valeur; jouerNote(sableMidi(n), DUREES[valeur]); }
  sableRafraichir();
}

// Applique une altération (dièse, bémol, bécarre) à la note sélectionnée, et aux prochaines.
function sableAlteration(valeur) {
  sable.altOutil = valeur;
  const n = sableNoteSelectionnee();
  if (n) { n.alt = valeur; jouerNote(sableMidi(n), DUREES[n.type]); }
  sableRafraichir();
}

// Retourne la note sélectionnée, ou null.
function sableNoteSelectionnee() {
  if (!sable.selection) return null;
  const i = sableIndexNote(sable.selection.k, sable.selection.pas);
  return i >= 0 ? sable.colonnes[sable.selection.k][i] : null;
}

// Ajoute une mesure (4 temps) à droite de la portée.
function sableAjouterMesure() {
  if (sable.mesures >= SABLE_MESURES_MAX) {
    document.getElementById('legende-sable').textContent = 'Nombre maximal de mesures atteint.';
    return;
  }
  sable.mesures++;
  sableRafraichir();
  // On fait défiler jusqu’à la nouvelle mesure
  const defile = document.querySelector('.defile');
  if (defile) defile.scrollLeft = defile.scrollWidth;
}

// Active ou désactive la gomme.
function sableGomme() {
  sable.gomme = !sable.gomme;
  const b = document.getElementById('btn-gomme');
  b.setAttribute('aria-pressed', sable.gomme ? 'true' : 'false');
  b.textContent = sable.gomme ? '🧽 Gomme activée' : '🧽 Gomme';
}

// Vide le bac à sable (toutes les mesures gardées, sans notes).
function sableEffacerTout() {
  sable.colonnes = [];
  sable.selection = null;
  sableAssurerColonnes();
  sableRafraichir();
}

// Joue la partition, colonne par colonne. Un accord se joue en même temps.
function sableJouer() {
  if (jeuEnCours) return;
  if (!sable.colonnes.some(col => col.length > 0)) {
    document.getElementById('legende-sable').textContent = 'Pose d’abord une note !';
    return;
  }
  jeuEnCours = true;
  let temps = 0;
  sable.colonnes.forEach(col => {
    // Une colonne vide est un silence d’un temps
    const duree = col.length ? DUREES[col[0].type] : DUREES.noire;
    const debut = temps * 1000;
    col.forEach(n => setTimeout(() => jouerNote(sableMidi(n), duree), debut));
    temps += duree;
  });
  setTimeout(() => { jeuEnCours = false; }, temps * 1000 + 300);
}

/* ===== SECTION : Démarrage du bac à sable ===== */

// Branche la portée et les boutons du bac à sable. Appelé au démarrage de l’appli.
function sableInitialiser() {
  sableAssurerColonnes();
  const svg = document.getElementById('portee-sable');
  svg.addEventListener('pointerdown', sableDebut);
  svg.addEventListener('pointermove', sableDeplacer);
  svg.addEventListener('pointerup', sableFin);
  svg.addEventListener('pointercancel', sableAnnuler);
  const lier = (id, action) => document.getElementById(id).addEventListener('click', action);
  lier('sable-noire', () => sableOutil('noire'));
  lier('sable-blanche', () => sableOutil('blanche'));
  lier('sable-ronde', () => sableOutil('ronde'));
  lier('sable-diese', () => sableAlteration(1));
  lier('sable-bemol', () => sableAlteration(-1));
  lier('sable-becarre', () => sableAlteration(0));
  lier('sable-mesure', sableAjouterMesure);
  lier('btn-gomme', sableGomme);
  lier('btn-jouer-partition', sableJouer);
  lier('btn-effacer', sableEffacerTout);
  sableRafraichir();
}
