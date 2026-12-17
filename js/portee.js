/*
 * Projet : Solfège Sax  ·  Version : 2.0.0  ·  Date : 17/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.5 (Anthropic)
 *
 * Module : dessin des portées en SVG (clé, notes, accords, silences, altérations, mesures).
 * Les symboles musicaux viennent de la police locale « SolfegeMusique » (norme SMuFL) :
 * avec une taille de 56 px, un interligne vaut 14 px, comme notre portée.
 */

/* ===== SECTION : Géométrie ===== */

// Hauteur de la 1re ligne (mi4, pas 30) et écart entre deux pas, en pixels du viewBox
const Y_MI4 = 170;
const ECART_PAS = 7;
// Zone verticale visible du dessin (du haut des notes aiguës aux noms sous la portée)
const VUE_Y = 52, VUE_H = 196;
// Couleur d’encre par défaut
const ENCRE = '#3c3c3c';
// Symboles SMuFL (points de code de la police musicale)
const GLYPHES = {
  cle: '\uE050', ronde: '\uE0A2', blanche: '\uE0A3', noire: '\uE0A4',
  sRonde: '\uE4E3', sBlanche: '\uE4E4', sNoire: '\uE4E5', sCroche: '\uE4E6',
  bemol: '\uE260', becarre: '\uE261', diese: '\uE262',
  drapeauHaut: '\uE240', drapeauBas: '\uE241', point: '\uE1E7'
};
// Largeurs des symboles en px (unités de la police × 0,056)
const LARGEUR = { tete: 16.5, ronde: 23.6, diese: 14, bemol: 12.7, becarre: 9.4, silence: 15.5 };
// Couleurs associées aux noms de notes (do → si), pour les noms et les pavés
const COULEURS_NOTES = ['#e5484d', '#f76b15', '#b88700', '#30a46c', '#0090ff', '#6e56cf', '#d6409f'];

// Ordonnée d’un pas sur la portée.
function yDuPas(p) { return Y_MI4 - (p - 30) * ECART_PAS; }

// Pas le plus proche d’une ordonnée.
function pasDuY(y) { return Math.round((Y_MI4 - y) / ECART_PAS) + 30; }

// Convertit une position à l’écran (clientX, clientY) en coordonnées du dessin SVG.
function pointDansSvg(svg, cx, cy) {
  const pt = svg.createSVGPoint();
  pt.x = cx; pt.y = cy;
  const m = svg.getScreenCTM();
  if (!m) return { x: 0, y: 0 };
  const r = pt.matrixTransform(m.inverse());
  return { x: r.x, y: r.y };
}

/* ===== SECTION : Primitives ===== */

// Écrit un symbole de la police musicale.
function glyphe(parent, car, x, y, couleur, classe) {
  const t = svgEl('text', { x: x, y: y, class: 'glyphe' + (classe ? ' ' + classe : ''), fill: couleur || ENCRE });
  t.textContent = car;
  parent.appendChild(t);
  return t;
}

// Dessine les 5 lignes, la clé de sol et le chiffrage ; renvoie l’abscisse où la musique commence.
function dessinerPortee(svg, largeur, opts) {
  opts = opts || {};
  for (let i = 0; i < 5; i++) {
    const y = Y_MI4 - i * 2 * ECART_PAS;
    svg.appendChild(svgEl('line', { x1: 4, x2: largeur - 4, y1: y, y2: y, stroke: ENCRE, 'stroke-width': 1.4 }));
  }
  if (opts.cle === false) return 16;
  glyphe(svg, GLYPHES.cle, 8, yDuPas(32));
  if (!opts.chiffrage) return 58;
  glyphe(svg, String.fromCharCode(0xE080 + opts.chiffrage), 52, yDuPas(36));
  glyphe(svg, String.fromCharCode(0xE080 + 4), 52, yDuPas(32));
  return 86;
}

// Dessine une barre de mesure (double épaisse à la fin du morceau).
function dessinerBarre(svg, x, finale) {
  const y1 = yDuPas(38), y2 = yDuPas(30);
  if (finale) {
    svg.appendChild(svgEl('line', { x1: x - 7, x2: x - 7, y1: y1, y2: y2, stroke: ENCRE, 'stroke-width': 1.4 }));
    svg.appendChild(svgEl('line', { x1: x - 2, x2: x - 2, y1: y1, y2: y2, stroke: ENCRE, 'stroke-width': 4 }));
  } else {
    svg.appendChild(svgEl('line', { x1: x, x2: x, y1: y1, y2: y2, stroke: ENCRE, 'stroke-width': 1.4 }));
  }
}

// Dessine une note ou un accord centré en x ; renvoie le groupe <g> créé.
// notes : [{p, a}] ; d : durée en croches ; opts : couleur, opacite, nom, tige ('haut'/'bas'), sansTige.
function dessinerNotes(parent, x, notes, d, opts) {
  opts = opts || {};
  const g = svgEl('g', { class: 'ev' + (opts.classe ? ' ' + opts.classe : '') });
  if (opts.opacite !== undefined) g.setAttribute('opacity', opts.opacite);
  const coul = opts.couleur || ENCRE;
  const tri = notes.slice().sort((u, v) => u.p - v.p);
  const pMin = tri[0].p, pMax = tri[tri.length - 1].p;
  const ronde = d >= 8;
  const w = ronde ? LARGEUR.ronde : LARGEUR.tete;
  const car = ronde ? GLYPHES.ronde : (d >= 4 ? GLYPHES.blanche : GLYPHES.noire);
  const dir = opts.tige || ((pMax - 34) > (34 - pMin) ? 'bas' : 'haut');

  // Lignes supplémentaires (sous et sur la portée)
  const ledger = (p) => g.appendChild(svgEl('line', { x1: x - w / 2 - 5, x2: x + w / 2 + 5, y1: yDuPas(p), y2: yDuPas(p), stroke: coul, 'stroke-width': 1.6 }));
  for (let p = 28; p >= pMin; p -= 2) ledger(p);
  for (let p = 40; p <= pMax; p += 2) ledger(p);

  // Têtes (une seconde dans un accord est décalée sur le côté) et altérations
  let decalePrec = false, accIndex = 0;
  tri.forEach((n, i) => {
    let dx = 0;
    if (i > 0 && n.p - tri[i - 1].p === 1 && !decalePrec) { dx = dir === 'haut' ? w - 1 : -(w - 1); decalePrec = true; } else decalePrec = false;
    const y = yDuPas(n.p);
    glyphe(g, car, x - w / 2 + dx, y, coul);
    if (n.a) {
      const sym = n.a > 0 ? GLYPHES.diese : (n.a < 0 ? GLYPHES.bemol : GLYPHES.becarre);
      const lw = n.a > 0 ? LARGEUR.diese : LARGEUR.bemol;
      glyphe(g, sym, x - w / 2 - lw - 4 - (accIndex % 2) * 13, y, coul);
      accIndex++;
    }
    if (n.becarre) glyphe(g, GLYPHES.becarre, x - w / 2 - LARGEUR.becarre - 4, y, coul);
    if (d === 3 || d === 6) {
      const yp = surLigne(n.p) ? y - ECART_PAS : y;
      glyphe(g, GLYPHES.point, x + w / 2 + 5 + Math.max(0, dx), yp, coul);
    }
  });

  // Tige et drapeau (sauf ronde)
  if (!ronde && !opts.sansTige) {
    if (dir === 'haut') {
      const xs = x + w / 2 - 0.9;
      const yFin = Math.min(yDuPas(pMax) - 49, yDuPas(34));
      g.appendChild(svgEl('line', { class: 'tige', x1: xs, x2: xs, y1: yDuPas(pMin) - 1, y2: yFin, stroke: coul, 'stroke-width': 1.8 }));
      if (d === 1) glyphe(g, GLYPHES.drapeauHaut, xs - 0.9, yFin, coul);
    } else {
      const xs = x - w / 2 + 0.9;
      const yFin = Math.max(yDuPas(pMin) + 49, yDuPas(34));
      g.appendChild(svgEl('line', { class: 'tige', x1: xs, x2: xs, y1: yDuPas(pMax) + 1, y2: yFin, stroke: coul, 'stroke-width': 1.8 }));
      if (d === 1) glyphe(g, GLYPHES.drapeauBas, xs - 0.9, yFin, coul);
    }
  }

  // Nom sous la portée, dans la couleur de la note
  if (opts.nom) {
    const t = svgEl('text', { x: x, y: 236, class: 'nom', fill: COULEURS_NOTES[((tri[tri.length - 1].p % 7) + 7) % 7] });
    t.textContent = tri.map(n => nomNote(n.p, n.a)).reverse().join(' ');
    g.appendChild(t);
  }
  parent.appendChild(g);
  return g;
}

// Dessine un silence d’une durée donnée (en croches) centré en x.
function dessinerSilence(parent, x, d, opts) {
  opts = opts || {};
  const g = svgEl('g', { class: 'ev silence' + (opts.classe ? ' ' + opts.classe : '') });
  const coul = opts.couleur || ENCRE;
  const w = LARGEUR.silence;
  let car = GLYPHES.sNoire, y = yDuPas(34);
  if (d >= 8) { car = GLYPHES.sRonde; y = yDuPas(36); }
  else if (d >= 4) { car = GLYPHES.sBlanche; }
  else if (d === 1) { car = GLYPHES.sCroche; }
  glyphe(g, car, x - w / 2, y, coul);
  if (d === 3 || d === 6) glyphe(g, GLYPHES.point, x + w / 2 + 3, yDuPas(35), coul);
  parent.appendChild(g);
  return g;
}

/* ===== SECTION : Notes isolées (exercices, tutos) ===== */

// Dessine une portée avec des notes espacées régulièrement ; renvoie les abscisses des notes.
// liste : [{p, a, d}] ; opts : espacement, noms, couleurs[], largeurMin, chiffrage.
function dessinerNotesSimples(svg, liste, opts) {
  opts = opts || {};
  vider(svg);
  const esp = opts.espacement || 70;
  const debutMusique = opts.chiffrage ? 86 : 58;
  const largeur = Math.max(opts.largeurMin || 300, debutMusique + 30 + liste.length * esp);
  svg.setAttribute('viewBox', '0 ' + VUE_Y + ' ' + largeur + ' ' + VUE_H);
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  const x0 = dessinerPortee(svg, largeur, { chiffrage: opts.chiffrage });
  const libre = largeur - x0 - 20;
  const pas = liste.length ? Math.min(esp * 1.6, libre / liste.length) : esp;
  const xs = [];
  liste.forEach((n, i) => {
    const x = x0 + 20 + pas * (i + 0.5);
    xs.push(x);
    const d = n.d || 2;
    if (n.silence) dessinerSilence(svg, x, d, { couleur: opts.couleurs && opts.couleurs[i] });
    else dessinerNotes(svg, x, n.notes || [{ p: n.p, a: n.a || 0 }], d, { couleur: opts.couleurs && opts.couleurs[i], nom: opts.noms, opacite: n.opacite });
  });
  return { xs: xs, largeur: largeur, x0: x0 };
}

/* ===== SECTION : Partition complète (lecteur, compositeur) ===== */

// Calcule la mise en page horizontale : une largeur fixe par croche, un espace au début de chaque mesure.
function miseEnPage(temps, nbMesures, largeurCroche, avecChiffrage) {
  const slots = temps * 2;
  const LC = largeurCroche || 32, PM = 22;
  const xDebut = avecChiffrage === false ? 58 : 86;
  const largeurMesure = slots * LC + PM;
  const mp = {
    slots: slots, LC: LC, PM: PM, xDebut: xDebut, largeurMesure: largeurMesure, nbMesures: nbMesures,
    largeur: xDebut + nbMesures * largeurMesure + 14,
    // Abscisse du début d’une case (croche) ; accepte une position décimale
    xCase: (pos) => {
      const ent = Math.floor(pos), m = Math.floor(ent / slots);
      return xDebut + m * largeurMesure + PM + (ent % slots) * LC + (pos - ent) * LC;
    },
    // Centre de la tête d’une note qui commence à la case « debut »
    xNote: (debut) => mp.xCase(debut) + 10,
    // Case (croche) la plus proche d’une abscisse, ou -1 hors des mesures
    caseDuX: (x) => {
      const rel = x - xDebut;
      if (rel < 0) return 0;
      const m = Math.floor(rel / largeurMesure);
      if (m >= nbMesures) return -1;
      const dans = rel - m * largeurMesure - PM;
      const c = Math.max(0, Math.min(slots - 1, Math.floor(dans / LC)));
      return m * slots + c;
    }
  };
  return mp;
}

// Découpe un trou en silences alignés sur les temps (le plus long possible à chaque fois).
function silencesPourTrou(debut, fin, slots) {
  const res = [];
  let pos = debut;
  while (pos < fin) {
    const dansMesure = pos % slots;
    // Mesure entièrement vide : une pause, quelle que soit la mesure
    if (dansMesure === 0 && fin - pos >= slots) { res.push({ debut: pos, d: 8, mesureEntiere: true }); pos += slots; continue; }
    let r = 1;
    for (const essai of [4, 2, 1]) if (essai <= fin - pos && dansMesure % essai === 0 && dansMesure + essai <= slots) { r = essai; break; }
    res.push({ debut: pos, d: r });
    pos += r;
  }
  return res;
}

// Dessine une partition entière ; renvoie la mise en page et les groupes SVG de chaque événement.
// partition : {temps, evenements:[{debut, d, notes}], fin} ; opts : largeurCroche, noms, grille,
// mesuresMin, couleur(i), echelle, selection (fonction (i, note) → couleur).
function dessinerPartition(svg, partition, opts) {
  opts = opts || {};
  vider(svg);
  const temps = partition.temps || 4;
  const slots = temps * 2;
  const fin = partition.fin || partition.evenements.reduce((m, e) => Math.max(m, e.debut + e.d), 0);
  const nbMesures = Math.max(opts.mesuresMin || 1, Math.ceil(fin / slots) || 1);
  const mp = miseEnPage(temps, nbMesures, opts.largeurCroche, true);
  const echelle = opts.echelle || 1;
  svg.setAttribute('viewBox', '0 ' + VUE_Y + ' ' + mp.largeur + ' ' + VUE_H);
  svg.setAttribute('width', Math.round(mp.largeur * echelle));
  svg.setAttribute('height', Math.round(VUE_H * echelle));

  // Grille légère : un repère par temps (aide à placer les notes)
  if (opts.grille) {
    for (let c = 0; c < nbMesures * slots; c++) {
      const x = mp.xCase(c);
      if (c % 2 === 0) svg.appendChild(svgEl('rect', { x: x, y: yDuPas(44), width: mp.LC * 2, height: yDuPas(25) - yDuPas(44), fill: (c / 2) % 2 ? '#f3fbff' : '#fbfbfb' }));
    }
  }
  dessinerPortee(svg, mp.largeur, { chiffrage: temps });
  for (let m = 1; m <= nbMesures; m++) dessinerBarre(svg, mp.xDebut + m * mp.largeurMesure, m === nbMesures);

  // Silences automatiques dans les trous (cases non couvertes)
  const couvert = new Array(nbMesures * slots).fill(false);
  partition.evenements.forEach(e => { for (let c = e.debut; c < e.debut + e.d && c < couvert.length; c++) couvert[c] = true; });
  if (opts.silencesAuto !== false) {
    let c = 0;
    while (c < couvert.length) {
      if (couvert[c]) { c++; continue; }
      const debutTrou = c;
      while (c < couvert.length && !couvert[c] && (c === debutTrou || c % slots !== 0)) c++;
      silencesPourTrou(debutTrou, c, slots).forEach(s => {
        const x = s.mesureEntiere ? mp.xCase(s.debut) + (slots * mp.LC) / 2 : mp.xNote(s.debut);
        dessinerSilence(svg, x, s.d, { couleur: '#9a9a9a' });
      });
    }
  }

  // Notes, accords et silences écrits
  const groupes = partition.evenements.map((e, i) => {
    const x = mp.xNote(e.debut);
    const couleur = opts.couleur ? opts.couleur(i) : undefined;
    const g = e.notes.length ? dessinerNotes(svg, x, e.notes, e.d, { couleur: couleur, nom: opts.noms, opacite: e.opacite })
      : dessinerSilence(svg, x, e.d, { couleur: couleur });
    g.setAttribute('data-i', i);
    return g;
  });
  return { mp: mp, groupes: groupes, nbMesures: nbMesures };
}

// Ajoute (ou renvoie) la barre verticale qui suit la lecture.
function curseurLecture(svg) {
  let c = svg.querySelector('.curseur');
  if (!c) {
    c = svgEl('rect', { class: 'curseur', x: 0, y: yDuPas(44), width: 3, height: yDuPas(25) - yDuPas(44), fill: '#1cb0f6', opacity: 0.8, rx: 1.5 });
    svg.appendChild(c);
  }
  return c;
}
