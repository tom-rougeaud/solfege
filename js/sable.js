/*
 * Projet : Solfax  ·  Version : 2.1.0  ·  Date : 17/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.5 (Anthropic)
 *
 * Module : compositeur (bac à sable). Chaque note : {debut, d, p, a}
 * debut = case de départ (1 case = 1 croche), d = durée en croches, p = pas, a = altération.
 * Des notes au même début forment un accord ; les trous deviennent des silences automatiques.
 */

/* ===== SECTION : Constantes ===== */

const SABLE_LC = 36;                 // largeur d’une croche (px du dessin)
const SABLE_MESURES_MAX = 64;
const SABLE_APPUI_LONG = 450;        // ms avant de pouvoir déplacer une note
const SABLE_HISTORIQUE = 60;         // nombre d’annulations possibles
const CYCLE_DUREES = [2, 4, 8, 1];   // appui sur une note sélectionnée : noire → blanche → ronde → croche
const AIDES_DUREES = {
  1: 'Croche : ½ temps (un petit drapeau). Deux croches = une noire.',
  2: 'Noire : 1 temps. C’est la note la plus courante.',
  3: 'Noire pointée : 1 temps ½. Le point ajoute la moitié.',
  4: 'Blanche : 2 temps.',
  6: 'Blanche pointée : 3 temps.',
  8: 'Ronde : 4 temps, toute une mesure en 4/4.'
};

/* ===== SECTION : État ===== */

const sable = {
  id: null, titre: '', temps: 4, tempo: 90, mesures: 2, notes: [],
  duree: 2, alt: 0, gomme: false, selection: null, noms: false,
  historique: [], futur: [], rendu: null, svg: null, geste: null, lecteur: null
};

/* ===== SECTION : Conversion composition ↔ partition ===== */

// Regroupe les notes en événements (accords) triés, pour l’affichage et la lecture.
function evenementsDe(notes) {
  const parDebut = new Map();
  notes.forEach((n, i) => {
    if (!parDebut.has(n.debut)) parDebut.set(n.debut, { debut: n.debut, d: n.d, notes: [], indices: [] });
    const e = parDebut.get(n.debut);
    e.notes.push({ p: n.p, a: n.a }); e.indices.push(i);
  });
  return Array.from(parDebut.values()).sort((u, v) => u.debut - v.debut);
}

// Partition jouable d’une composition sauvegardée.
function partitionDeComposition(c) {
  const evs = evenementsDe(c.notes);
  const fin = evs.reduce((m, e) => Math.max(m, e.debut + e.d), 0);
  return { titre: c.titre || 'Sans titre', tempo: c.tempo, temps: c.temps, evenements: evs, fin: fin };
}

// Partition du compositeur (la fin couvre toutes les mesures affichées).
function partitionSable() {
  const evs = evenementsDe(sable.notes);
  const fin = evs.reduce((m, e) => Math.max(m, e.debut + e.d), 0);
  return { titre: sable.titre, tempo: sable.tempo, temps: sable.temps, evenements: evs, fin: fin };
}

// Charge une partition (morceau de la bibliothèque) dans le compositeur.
function chargerDansSable(part) {
  const notes = [];
  part.evenements.forEach(e => e.notes.forEach(n => {
    if ([1, 2, 3, 4, 6, 8].includes(e.d) && n.p >= PAS_SABLE_MIN && n.p <= PAS_SABLE_MAX) notes.push({ debut: e.debut, d: e.d, p: n.p, a: n.a || 0 });
  }));
  const slots = part.temps * 2;
  ouvrirComposition({ id: null, titre: part.titre + ' (ma version)', temps: part.temps, tempo: part.tempo, mesures: Math.max(1, Math.ceil(part.fin / slots)) + 1, notes: notes });
  montrerVue('sable');
}

// Ouvre une composition dans le compositeur.
function ouvrirComposition(c) {
  const propre = nettoyerComposition(Object.assign({ notes: [] }, c)) || { titre: '', temps: 4, tempo: 90, mesures: 2, notes: [] };
  sable.id = c.id || null;
  sable.titre = propre.titre === 'Sans titre' && !c.titre ? '' : propre.titre;
  sable.temps = propre.temps; sable.tempo = propre.tempo; sable.mesures = propre.mesures; sable.notes = propre.notes;
  sable.selection = null; sable.historique = []; sable.futur = [];
  if (sable.lecteur) sable.lecteur.arreter(true);
  document.getElementById('sable-titre').value = sable.titre;
  document.getElementById('sable-tempo').value = sable.tempo;
  document.getElementById('sable-tempo-val').textContent = sable.tempo;
  document.getElementById('sable-mesure').value = String(sable.temps);
  dessinerSable();
  sauverBrouillon();
}

/* ===== SECTION : Historique (annuler / refaire) ===== */

// Mémorise l’état avant une modification.
function memoriser() {
  sable.historique.push(JSON.stringify({ n: sable.notes, m: sable.mesures, t: sable.temps }));
  if (sable.historique.length > SABLE_HISTORIQUE) sable.historique.shift();
  sable.futur = [];
}

// Annule la dernière modification.
function annulerSable() {
  if (!sable.historique.length) { aideSable('Rien à annuler.'); return; }
  sable.futur.push(JSON.stringify({ n: sable.notes, m: sable.mesures, t: sable.temps }));
  restaurer(sable.historique.pop());
  aideSable('↶ Annulé.');
}

// Refait la modification annulée.
function refaireSable() {
  if (!sable.futur.length) { aideSable('Rien à refaire.'); return; }
  sable.historique.push(JSON.stringify({ n: sable.notes, m: sable.mesures, t: sable.temps }));
  restaurer(sable.futur.pop());
  aideSable('↷ Refait.');
}

// Remet un état mémorisé.
function restaurer(json) {
  const e = JSON.parse(json);
  sable.notes = e.n; sable.mesures = e.m; sable.temps = e.t;
  document.getElementById('sable-mesure').value = String(sable.temps);
  sable.selection = null;
  dessinerSable(); sauverBrouillon();
}

/* ===== SECTION : Règles de placement ===== */

// Cases par mesure.
function casesParMesure() { return sable.temps * 2; }

// Début de l’accord qui couvre la case « c » (ou -1 si la case est libre).
function accordQuiCouvre(c) {
  const n = sable.notes.find(x => x.debut <= c && c < x.debut + x.d);
  return n ? n.debut : -1;
}

// Place libre à partir de la case « c » : jusqu’à la prochaine note ou la fin de la mesure.
function placeLibre(c, ignorer) {
  const finMesure = (Math.floor(c / casesParMesure()) + 1) * casesParMesure();
  let fin = finMesure;
  sable.notes.forEach(n => { if (n !== ignorer && n.debut > c && n.debut < fin) fin = n.debut; });
  return fin - c;
}

// Plus longue durée possible (≤ voulue) qui tient dans « place ».
function dureeQuiTient(voulue, place) {
  if (voulue <= place) return voulue;
  return [8, 6, 4, 3, 2, 1].find(d => d <= place) || 0;
}

// Ajoute une note en case « c », pas « p » ; renvoie la note créée ou null (avec un conseil).
function poserNote(c, p, a, dVoulue, silencieux) {
  const debutAccord = sable.notes.some(n => n.debut === c) ? c : -1;
  if (debutAccord >= 0) {
    const existante = sable.notes.find(n => n.debut === c && n.p === p);
    if (existante) return existante;
    const d = sable.notes.find(n => n.debut === c).d;
    const n = { debut: c, d: d, p: p, a: a };
    sable.notes.push(n);
    if (!silencieux) aideSable('🎶 Accord : plusieurs notes jouées en même temps. (Pour changer sa durée, choisis-en une nouvelle en haut.)');
    return n;
  }
  if (accordQuiCouvre(c) >= 0) {
    if (!silencieux) aideSable('Ici, une note dure encore. Pose ta note après elle, ou touche le début de la note pour faire un accord.');
    return null;
  }
  const place = placeLibre(c);
  const d = dureeQuiTient(dVoulue, place);
  if (!d) return null;
  if (d < dVoulue && !silencieux) aideSable('Note raccourcie en ' + infoDuree(d).nom + ' : il n’y a plus assez de place dans la mesure.');
  else if (!silencieux) aideSable(nomRepere(p, a) + ' · ' + infoDuree(d).nom + ' (' + infoDuree(d).temps + '). Appui long dessus pour la déplacer.');
  const n = { debut: c, d: d, p: p, a: a };
  sable.notes.push(n);
  // On garde toujours une mesure vide à la fin pour continuer à écrire
  const derniere = Math.floor(c / casesParMesure());
  if (derniere >= sable.mesures - 1 && sable.mesures < SABLE_MESURES_MAX) sable.mesures++;
  return n;
}

/* ===== SECTION : Dessin ===== */

// Redessine la portée du compositeur.
function dessinerSable() {
  const boite = document.getElementById('sable-portee');
  const defile = boite.scrollLeft;
  vider(boite);
  const svg = svgEl('svg', { class: 'portee', role: 'img', 'aria-label': 'Portée du compositeur' });
  // Le défilement au doigt est géré par l’appli : glisser vite à l’horizontale fait défiler,
  // appuyer puis bouger pose ou déplace une note (le navigateur ne prend jamais la main).
  svg.style.touchAction = 'none';
  boite.appendChild(svg);
  const part = partitionSable();
  const evs = part.evenements;
  sable.rendu = dessinerPartition(svg, part, {
    largeurCroche: SABLE_LC, grille: true, mesuresMin: sable.mesures, noms: sable.noms, echelle: reglages.zoom,
    couleur: (i) => (sable.selection && evs[i].indices.includes(sable.notes.indexOf(sable.selection)) ? '#1899d6' : undefined)
  });
  sable.evs = evs;
  sable.svg = svg;
  // Cercle autour de la note sélectionnée
  if (sable.selection) {
    svg.appendChild(svgEl('circle', { cx: sable.rendu.mp.xNote(sable.selection.debut), cy: yDuPas(sable.selection.p), r: 14, fill: 'none', stroke: '#1cb0f6', 'stroke-width': 2.5, 'stroke-dasharray': '5 4' }));
  }
  brancherGestes(svg);
  boite.scrollLeft = defile;
  majOutilsSable();
}

// Affiche un conseil sous le titre.
function aideSable(t) { colorer(document.getElementById('sable-aide'), t); }

/* ===== SECTION : Gestes (poser, sélectionner, déplacer, effacer) ===== */

// Note dont la tête est sous le point (en coordonnées du dessin), ou null.
function noteSous(pt) {
  let meilleure = null, ecart = 99;
  sable.notes.forEach(n => {
    const dx = Math.abs(sable.rendu.mp.xNote(n.debut) - pt.x), dy = Math.abs(yDuPas(n.p) - pt.y);
    if (dx < 15 && dy < 9 && dx + dy < ecart) { ecart = dx + dy; meilleure = n; }
  });
  return meilleure;
}

// Case et pas sous un point ; null hors de la portée.
function caseSous(pt) {
  const c = sable.rendu.mp.caseDuX(pt.x);
  if (c < 0) return null;
  return { c: c, p: Math.max(PAS_SABLE_MIN, Math.min(PAS_SABLE_MAX, pasDuY(pt.y))) };
}

// Branche les gestes sur la portée.
function brancherGestes(svg) {
  svg.addEventListener('pointerdown', gesteDebut);
  svg.addEventListener('pointermove', gesteMouvement);
  svg.addEventListener('pointerup', gesteFin);
  svg.addEventListener('pointercancel', gesteAnnule);
}

// Début d’un geste : gomme, sélection (appui long = déplacer) ou pose d’une nouvelle note.
function gesteDebut(e) {
  if (e.button > 0) return;
  assurerAudio();
  const pt = pointDansSvg(sable.svg, e.clientX, e.clientY);
  const touchee = noteSous(pt);
  const g = { x0: e.clientX, y0: e.clientY, t0: Date.now(), note: touchee, mode: null, tactile: e.pointerType === 'touch', id: e.pointerId };
  sable.geste = g;
  if (sable.gomme) {
    if (touchee) { memoriser(); sable.notes.splice(sable.notes.indexOf(touchee), 1); sable.selection = null; vibrer(25); dessinerSable(); sauverBrouillon(); aideSable('🧽 Note effacée.'); }
    sable.geste = null;
    return;
  }
  if (touchee) {
    g.mode = 'appui';
    g.minuterie = setTimeout(() => {
      if (sable.geste !== g || g.mode !== 'appui') return;
      g.mode = 'deplacer';
      vibrer(35);
      aideSable('✋ Déplace la note, puis lâche-la où tu veux.');
      g.cible = caseSous(pt);
      montrerApercu(g, e);
    }, SABLE_APPUI_LONG);
  } else {
    const cs = caseSous(pt);
    if (!cs) { sable.geste = null; return; }
    g.mode = 'poser';
    g.cible = cs;
    montrerApercu(g, e);
  }
  try { sable.svg.setPointerCapture(e.pointerId); } catch (err) { /* déjà capturé */ }
}

// Mouvement : l’aperçu suit le doigt.
function gesteMouvement(e) {
  const g = sable.geste;
  if (!g) return;
  const boite = document.getElementById('sable-portee');
  // Glissé rapide et horizontal au début du geste (hors d’un déplacement de note) : on fait défiler la portée
  if (!g.decide && Math.hypot(e.clientX - g.x0, e.clientY - g.y0) > 10) {
    g.decide = true;
    const dx = Math.abs(e.clientX - g.x0), dy = Math.abs(e.clientY - g.y0);
    if (g.tactile && g.mode !== 'deplacer' && Date.now() - g.t0 < 220 && dx > dy * 1.5) {
      clearTimeout(g.minuterie); retirerApercu();
      g.mode = 'defile'; g.defile0 = boite.scrollLeft;
    }
  }
  if (g.mode === 'defile') { boite.style.scrollBehavior = 'auto'; boite.scrollLeft = g.defile0 - (e.clientX - g.x0); return; }
  if (g.mode === 'appui' && Math.hypot(e.clientX - g.x0, e.clientY - g.y0) > 10) {
    // Avec la souris, glisser une note la déplace tout de suite
    if (!g.tactile) { clearTimeout(g.minuterie); g.mode = 'deplacer'; } else return;
  }
  if (g.mode !== 'poser' && g.mode !== 'deplacer') return;
  const cs = caseSous(pointDansSvg(sable.svg, e.clientX, e.clientY));
  if (!cs) return;
  if (!g.cible || cs.c !== g.cible.c || cs.p !== g.cible.p) {
    g.cible = cs;
    montrerApercu(g, e);
  } else majLoupe(g, e);
}

// Fin du geste : pose, déplacement, ou appui court (sélection puis changement de durée).
function gesteFin(e) {
  const g = sable.geste;
  sable.geste = null;
  if (!g) return;
  clearTimeout(g.minuterie);
  retirerApercu();
  if (g.mode === 'defile') { document.getElementById('sable-portee').style.scrollBehavior = ''; return; }
  if (g.mode === 'poser' && g.cible) {
    memoriser();
    const n = poserNote(g.cible.c, g.cible.p, sable.alt, sable.duree);
    if (n) { sable.selection = n; jouerNote(midiDuPas(n.p, n.a), secondes(n.d, sable.tempo) * 0.9); vibrer(15); }
    else sable.historique.pop();
    dessinerSable(); sauverBrouillon();
    return;
  }
  if (g.mode === 'deplacer' && g.note && g.cible) {
    memoriser();
    const n = g.note, ancien = { debut: n.debut, p: n.p };
    sable.notes.splice(sable.notes.indexOf(n), 1);
    const nouvelle = poserNote(g.cible.c, g.cible.p, n.a, n.d);
    if (nouvelle) { sable.selection = nouvelle; jouerNote(midiDuPas(nouvelle.p, nouvelle.a), 0.5); }
    else { sable.notes.push(n); sable.historique.pop(); n.debut = ancien.debut; n.p = ancien.p; }
    dessinerSable(); sauverBrouillon();
    return;
  }
  if (g.mode === 'appui' && g.note) {
    const n = g.note;
    if (sable.selection === n) {
      // Note déjà sélectionnée : on change sa durée (et celle de son accord)
      const place = placeLibre(n.debut, n);
      const idx = CYCLE_DUREES.indexOf(n.d);
      let nouvelle = null;
      for (let k = 1; k <= CYCLE_DUREES.length; k++) {
        const d = CYCLE_DUREES[(Math.max(0, idx) + k) % CYCLE_DUREES.length];
        if (d <= place) { nouvelle = d; break; }
      }
      if (nouvelle && nouvelle !== n.d) { memoriser(); changerDureeAccord(n, nouvelle); aideSable(AIDES_DUREES[nouvelle]); }
    } else {
      sable.selection = n;
      aideSable(nomRepere(n.p, n.a) + ' · ' + infoDuree(n.d).nom + '. Touche-la encore pour changer sa durée, appui long pour la déplacer.');
    }
    jouerNote(midiDuPas(n.p, n.a), secondes(n.d, sable.tempo) * 0.9);
    dessinerSable(); sauverBrouillon();
  }
}

// Geste interrompu (le navigateur a pris la main, par exemple pour défiler).
function gesteAnnule() {
  const g = sable.geste;
  if (g) clearTimeout(g.minuterie);
  sable.geste = null;
  retirerApercu();
}

// Change la durée de toutes les notes d’un accord.
function changerDureeAccord(n, d) {
  sable.notes.forEach(x => { if (x.debut === n.debut) x.d = d; });
}

/* ===== SECTION : Aperçu et loupe (la note reste visible malgré le doigt) ===== */

// Dessine la note fantôme sous le doigt et la loupe au-dessus.
function montrerApercu(g, e) {
  retirerApercu();
  const c = g.cible;
  if (!c) return;
  const svg = sable.svg, mp = sable.rendu.mp;
  const groupe = svgEl('g', { class: 'apercu' });
  groupe.appendChild(svgEl('rect', { x: mp.xCase(c.c), y: yDuPas(c.p) - 6, width: mp.LC, height: 12, fill: '#1cb0f6', opacity: 0.18, rx: 5 }));
  groupe.appendChild(svgEl('line', { x1: 4, x2: mp.largeur - 4, y1: yDuPas(c.p), y2: yDuPas(c.p), stroke: '#1cb0f6', 'stroke-width': 1, opacity: 0.35 }));
  const d = g.mode === 'deplacer' && g.note ? g.note.d : sable.duree;
  const a = g.mode === 'deplacer' && g.note ? g.note.a : sable.alt;
  dessinerNotes(groupe, mp.xNote(c.c), [{ p: c.p, a: a }], d, { couleur: '#1899d6', opacite: 0.6 });
  svg.appendChild(groupe);
  g.apercuA = a; g.apercuD = d;
  majLoupe(g, e);
}

// Met à jour la loupe (petite portée agrandie au-dessus du doigt, du côté opposé à la main).
function majLoupe(g, e) {
  if (!g.tactile || !g.cible) return;
  let loupe = document.getElementById('loupe-sable');
  if (!loupe) {
    loupe = el('div', 'loupe'); loupe.id = 'loupe-sable';
    loupe.appendChild(svgEl('svg', { width: 120, height: 92, viewBox: '0 100 120 92' }));
    loupe.appendChild(el('div', ''));
    document.body.appendChild(loupe);
  }
  const mini = loupe.firstChild;
  vider(mini);
  for (let i = 0; i < 5; i++) mini.appendChild(svgEl('line', { x1: 0, x2: 120, y1: Y_MI4 - i * 14, y2: Y_MI4 - i * 14, stroke: ENCRE, 'stroke-width': 1.4 }));
  dessinerNotes(mini, 64, [{ p: g.cible.p, a: g.apercuA }], g.apercuD, { couleur: '#1899d6' });
  mini.setAttribute('viewBox', '0 ' + Math.min(100, yDuPas(g.cible.p) - 50) + ' 120 92');
  loupe.lastChild.textContent = nomRepere(g.cible.p, g.apercuA);
  const dx = reglages.main === 'gauche' ? 70 : -70;
  loupe.style.left = Math.max(70, Math.min(innerWidth - 70, e.clientX + dx)) + 'px';
  loupe.style.top = Math.max(130, e.clientY - 40) + 'px';
}

// Retire l’aperçu et la loupe.
function retirerApercu() {
  if (sable.svg) sable.svg.querySelectorAll('.apercu').forEach(x => x.remove());
  const l = document.getElementById('loupe-sable');
  if (l) l.remove();
}

/* ===== SECTION : Barre d’outils ===== */

// Petit bouton d’outil (icône + mot).
function boutonOutil(parent, id, icone, texte, action, classe) {
  const b = el('button', 'btn ' + (classe || 'blanc'));
  b.type = 'button'; if (id) b.id = id;
  b.appendChild(el('span', 'icone-outil', icone)); b.appendChild(el('span', '', texte));
  b.addEventListener('click', action);
  parent.appendChild(b);
  return b;
}

// Crée les trois panneaux du compositeur (Notes, Outils, Tempo) : tout tient sans faire défiler.
function construireOutilsSable() {
  const durees = document.getElementById('sable-durees');
  vider(durees);
  DUREES.forEach(x => {
    const b = el('button', 'btn blanc');
    b.type = 'button'; b.dataset.d = x.d;
    b.setAttribute('aria-label', x.nom + ', ' + x.temps);
    const mini = svgEl('svg', { width: 30, height: 42, viewBox: '0 104 44 70', 'aria-hidden': 'true' });
    dessinerNotes(mini, 16, [{ p: 31, a: 0 }], x.d, {});
    b.appendChild(mini);
    b.appendChild(el('span', '', x.temps.replace(' temps', 't')));
    b.addEventListener('click', () => choisirDuree(x.d));
    durees.appendChild(b);
  });
  // Altérations et flèches (monter / descendre la note, note précédente / suivante)
  const fleches = document.getElementById('sable-fleches');
  vider(fleches);
  boutonOutil(fleches, 'sable-diese', '♯', 'dièse', () => choisirAlteration(1));
  boutonOutil(fleches, 'sable-bemol', '♭', 'bémol', () => choisirAlteration(-1));
  boutonOutil(fleches, 'sable-naturel', '♮', 'naturel', () => choisirAlteration(0));
  boutonOutil(fleches, null, '⬆', 'monter', () => changerHauteur(1));
  boutonOutil(fleches, null, '⬇', 'descendre', () => changerHauteur(-1));
  boutonOutil(fleches, null, '◀', 'avant', () => selectionVoisine(-1));
  boutonOutil(fleches, null, '▶', 'après', () => selectionVoisine(1));
  // Clavier des noms : touche « Sol » → un Sol est ajouté à la suite
  const clavier = document.getElementById('sable-clavier');
  vider(clavier);
  NOMS.forEach((nom, rang) => {
    const b = el('button', 'pave n' + rang, nom);
    b.type = 'button';
    b.setAttribute('aria-label', 'Ajouter un ' + nom);
    b.addEventListener('click', () => ajouterParNom(rang));
    clavier.appendChild(b);
  });
  const outils = document.getElementById('sable-outils');
  vider(outils);
  boutonOutil(outils, 'sable-gomme', '🧽', 'gomme', basculerGomme);
  boutonOutil(outils, 'sable-suppr', '🗑️', 'supprimer', supprimerSelection);
  boutonOutil(outils, 'sable-annuler', '↶', 'annuler', annulerSable);
  boutonOutil(outils, 'sable-refaire', '↷', 'refaire', refaireSable);
  boutonOutil(outils, 'sable-plus', '➕', 'mesure', ajouterMesure, 'vert');
  boutonOutil(outils, 'sable-moins', '➖', 'mesure', retirerMesure);
  boutonOutil(outils, 'sable-nomsb', '🔤', 'noms', () => { sable.noms = !sable.noms; dessinerSable(); });
  boutonOutil(outils, 'sable-nouveau', '🆕', 'nouveau', nouvelleComposition);
  boutonOutil(outils, 'sable-ouvrir', '📂', 'ouvrir', fenetreOuvrir);
  boutonOutil(outils, 'sable-sauver', '💾', 'garder', garderComposition, 'bleu');
  boutonOutil(outils, 'sable-export', '📤', 'exporter', exporterComposition);
  boutonOutil(outils, 'sable-import', '📥', 'importer', () => document.getElementById('sable-fichier').click());
  const f = el('input'); f.type = 'file'; f.accept = '.json,application/json'; f.id = 'sable-fichier'; f.className = 'masque';
  f.addEventListener('change', () => { importerComposition(f.files[0]); f.value = ''; });
  outils.appendChild(f);
  // Onglets des panneaux
  document.querySelectorAll('#sable-onglets [data-panneau]').forEach(b => b.addEventListener('click', () => montrerPanneauSable(b.dataset.panneau)));
  montrerPanneauSable('notes');
}

// Affiche un seul panneau d’outils à la fois.
function montrerPanneauSable(nom) {
  document.querySelectorAll('.panneau-sable').forEach(p => p.classList.toggle('masque', p.dataset.nom !== nom));
  document.querySelectorAll('#sable-onglets [data-panneau]').forEach(b => b.setAttribute('aria-pressed', b.dataset.panneau === nom ? 'true' : 'false'));
}

/* ===== SECTION : Écrire au clavier des noms et aux flèches ===== */

// Ajoute une note par son nom, juste après la note sélectionnée (ou à la fin du morceau).
function ajouterParNom(rang) {
  assurerAudio();
  const sel = sable.selection;
  const derniere = sable.notes.reduce((m, n) => (n.debut + n.d > m.fin ? { fin: n.debut + n.d, p: n.p } : m), { fin: 0, p: 32 });
  let c = sel ? sel.debut + sel.d : derniere.fin;
  // Première case libre à partir de là (on écrit à la suite, pas en accord)
  while (sable.notes.some(n => n.debut <= c && c < n.debut + n.d)) c++;
  const ref = sel ? sel.p : derniere.p;
  let p = Math.floor(ref / 7) * 7 + rang;
  if (p - ref > 3) p -= 7; else if (ref - p > 3) p += 7;
  p = Math.max(PAS_SABLE_MIN, Math.min(PAS_SABLE_MAX, p));
  while (Math.floor(c / casesParMesure()) >= sable.mesures) sable.mesures++;
  memoriser();
  const n = poserNote(c, p, sable.alt, sable.duree);
  if (!n) { sable.historique.pop(); return; }
  sable.selection = n;
  jouerNote(midiDuPas(n.p, n.a), secondes(n.d, sable.tempo) * 0.9);
  dessinerSable(); sauverBrouillon();
  const boite = document.getElementById('sable-portee');
  suivreCurseur(boite, sable.rendu.mp.xNote(n.debut), reglages.zoom);
}

// Monte ou descend la note sélectionnée d’une marche (⬆ ⬇).
function changerHauteur(sens) {
  const n = sable.selection;
  if (!n) { aideSable('Touche d’abord une note pour la sélectionner.'); return; }
  let p = n.p + sens;
  while (sable.notes.some(x => x !== n && x.debut === n.debut && x.p === p)) p += sens;
  if (p < PAS_SABLE_MIN || p > PAS_SABLE_MAX) return;
  memoriser();
  n.p = p;
  jouerNote(midiDuPas(n.p, n.a), 0.4);
  aideSable(nomRepere(n.p, n.a) + (sens > 0 ? ' ⬆' : ' ⬇'));
  dessinerSable(); sauverBrouillon();
}

// Sélectionne la note précédente ou suivante (◀ ▶).
function selectionVoisine(sens) {
  if (!sable.notes.length) return;
  const tri = sable.notes.slice().sort((u, v) => u.debut - v.debut || u.p - v.p);
  const i = sable.selection ? tri.indexOf(sable.selection) : (sens > 0 ? -1 : tri.length);
  const n = tri[Math.max(0, Math.min(tri.length - 1, i + sens))];
  sable.selection = n;
  jouerNote(midiDuPas(n.p, n.a), 0.4);
  dessinerSable();
  suivreCurseur(document.getElementById('sable-portee'), sable.rendu.mp.xNote(n.debut), reglages.zoom);
}

// Met en évidence les outils actifs.
function majOutilsSable() {
  document.querySelectorAll('#sable-durees .btn').forEach(b => b.setAttribute('aria-pressed', Number(b.dataset.d) === sable.duree ? 'true' : 'false'));
  const etat = { 'sable-diese': sable.alt === 1, 'sable-bemol': sable.alt === -1, 'sable-naturel': sable.alt === 0, 'sable-gomme': sable.gomme, 'sable-nomsb': sable.noms };
  Object.keys(etat).forEach(id => { const b = document.getElementById(id); if (b) b.setAttribute('aria-pressed', etat[id] ? 'true' : 'false'); });
  const s = document.getElementById('sable-suppr'); if (s) s.disabled = !sable.selection;
}

// Choisit la durée des prochaines notes ; l’applique aussi à la note sélectionnée si elle tient.
function choisirDuree(d) {
  sable.duree = d;
  sable.gomme = false;
  let msg = AIDES_DUREES[d];
  const n = sable.selection;
  if (n && n.d !== d) {
    if (d <= placeLibre(n.debut, n)) { memoriser(); changerDureeAccord(n, d); jouerNote(midiDuPas(n.p, n.a), secondes(d, sable.tempo) * 0.9); sauverBrouillon(); }
    else msg += ' (Pas assez de place pour la note sélectionnée.)';
  }
  aideSable(msg);
  dessinerSable();
}

// Choisit l’altération des prochaines notes ; l’applique aussi à la note sélectionnée.
function choisirAlteration(a) {
  sable.alt = a;
  sable.gomme = false;
  const textes = { 1: '♯ Dièse : la note sonne un demi-ton plus aigu. Les prochaines notes auront un dièse.', '-1': '♭ Bémol : la note sonne un demi-ton plus grave. Les prochaines notes auront un bémol.', 0: '♮ Naturel : notes normales, sans dièse ni bémol.' };
  const n = sable.selection;
  if (n && n.a !== a) { memoriser(); n.a = a; jouerNote(midiDuPas(n.p, n.a), 0.6); sauverBrouillon(); }
  aideSable(textes[a]);
  dessinerSable();
}

// Active / désactive la gomme.
function basculerGomme() {
  sable.gomme = !sable.gomme;
  aideSable(sable.gomme ? '🧽 Gomme : touche une note pour l’effacer.' : 'Gomme rangée : tu peux de nouveau poser des notes.');
  dessinerSable();
}

// Supprime la note sélectionnée.
function supprimerSelection() {
  if (!sable.selection) return;
  memoriser();
  sable.notes.splice(sable.notes.indexOf(sable.selection), 1);
  sable.selection = null;
  dessinerSable(); sauverBrouillon();
}

// Ajoute une mesure à la fin et fait défiler jusqu’à elle.
function ajouterMesure() {
  if (sable.mesures >= SABLE_MESURES_MAX) { aideSable('Nombre maximal de mesures atteint.'); return; }
  memoriser();
  sable.mesures++;
  dessinerSable(); sauverBrouillon();
  const boite = document.getElementById('sable-portee');
  boite.scrollLeft = boite.scrollWidth;
  aideSable('➕ Mesure ajoutée (' + sable.mesures + ' en tout).');
}

// Retire la dernière mesure si elle est vide.
function retirerMesure() {
  if (sable.mesures <= 1) return;
  const debut = (sable.mesures - 1) * casesParMesure();
  if (sable.notes.some(n => n.debut + n.d > debut)) { aideSable('La dernière mesure contient des notes : efface-les d’abord.'); return; }
  memoriser();
  sable.mesures--;
  dessinerSable(); sauverBrouillon();
}

// Change le nombre de temps par mesure ; les notes qui dépasseraient une barre de mesure sont raccourcies.
function changerMesure(t) {
  memoriser();
  sable.temps = t;
  const lg = t * 2;
  sable.notes.forEach(n => {
    const fin = (Math.floor(n.debut / lg) + 1) * lg;
    if (n.debut + n.d > fin) n.d = dureeQuiTient(n.d, fin - n.debut) || 1;
  });
  const dernier = sable.notes.reduce((m, n) => Math.max(m, n.debut + n.d), 0);
  sable.mesures = Math.max(sable.mesures, Math.ceil(dernier / lg) + 1);
  dessinerSable(); sauverBrouillon();
}

/* ===== SECTION : Sauvegarde, ouverture, export ===== */

// Composition courante sous forme d’objet à sauvegarder.
function compositionActuelle() {
  return { id: sable.id, titre: sable.titre || 'Sans titre', temps: sable.temps, tempo: sable.tempo, mesures: sable.mesures, notes: sable.notes.map(n => ({ debut: n.debut, d: n.d, p: n.p, a: n.a })), date: aujourdHui() };
}

// Garde le travail en cours (même sans l’avoir sauvegardé).
function sauverBrouillon() { ecrire(CLES.brouillon, compositionActuelle()); }

// Sauvegarde dans « Mes compositions ».
function garderComposition() {
  if (!sable.notes.length) { aideSable('Pose au moins une note avant de garder ton morceau.'); return; }
  if (!sable.titre) { sable.titre = 'Mon morceau du ' + aujourdHui().split('-').reverse().join('/'); document.getElementById('sable-titre').value = sable.titre; }
  const liste = lire(CLES.compositions, []);
  if (!sable.id) sable.id = 'c' + Date.now().toString(36);
  const c = compositionActuelle();
  const i = liste.findIndex(x => x.id === c.id);
  if (i >= 0) liste[i] = c; else liste.unshift(c);
  ecrire(CLES.compositions, liste.slice(0, 200));
  sauverBrouillon();
  toast('💾 « ' + c.titre + ' » est gardé !', 'bon');
}

// Nouvelle composition vide.
function nouvelleComposition() {
  if (sable.notes.length && !confirm('Commencer un nouveau morceau ? (Pense à garder celui-ci avant.)')) return;
  ouvrirComposition({ id: null, titre: '', temps: 4, tempo: 90, mesures: 2, notes: [] });
  aideSable('Nouveau morceau. Touche la portée pour poser ta première note !');
}

// Fenêtre « Ouvrir » : mes compositions et morceaux de la bibliothèque.
function fenetreOuvrir() {
  const liste = document.getElementById('ouvrir-liste');
  vider(liste);
  const mes = lire(CLES.compositions, []);
  liste.appendChild(el('h3', '', 'Mes compositions'));
  if (!mes.length) liste.appendChild(el('p', 'consigne-sable', 'Aucune pour l’instant. Appuie sur « Garder » pour en enregistrer une.'));
  mes.forEach(c => {
    const l = el('div', 'ligne');
    l.appendChild(bouton('🎹 ' + c.titre, 'blanc petit', () => { fermerFenetre('fenetre-ouvrir'); ouvrirComposition(c); }));
    l.appendChild(bouton('🗑️', 'rouge petit', () => {
      if (!confirm('Supprimer « ' + c.titre + ' » ?')) return;
      ecrire(CLES.compositions, lire(CLES.compositions, []).filter(x => x.id !== c.id));
      fenetreOuvrir();
    }));
    liste.appendChild(l);
  });
  liste.appendChild(el('h3', '', 'Partir d’un morceau'));
  CONTENU.morceaux.forEach(m => {
    liste.appendChild(bouton('🎵 ' + m.titre, 'blanc petit large', () => { fermerFenetre('fenetre-ouvrir'); chargerDansSable(partitionDuMorceau(m)); }));
  });
  ouvrirFenetre('fenetre-ouvrir');
}

// Exporte la composition dans un fichier (à garder ou à partager).
function exporterComposition() {
  const c = compositionActuelle();
  const nom = (c.titre || 'morceau').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'morceau';
  telechargerJson({ app: APP_NOM, type: 'composition', version: SCHEMA, composition: c }, nom + '.json');
}

// Importe une composition depuis un fichier (vérifiée avant d’être ouverte).
async function importerComposition(fichier) {
  try {
    const d = await lireFichierJson(fichier);
    if (!d || d.app !== APP_NOM || d.type !== 'composition') throw new Error('Ce fichier n’est pas un morceau de Solfax.');
    const c = nettoyerComposition(d.composition);
    if (!c) throw new Error('Morceau illisible.');
    c.id = null;
    ouvrirComposition(c);
    toast('📥 Morceau importé : ' + c.titre, 'bon');
  } catch (e) { toast(e.message || 'Import impossible.', 'erreur'); }
}

/* ===== SECTION : Lecture et démarrage ===== */

// Branche les commandes du compositeur (une seule fois).
function initSable() {
  construireOutilsSable();
  sable.lecteur = new Lecteur({
    partition: partitionSable,
    tempo: () => sable.tempo,
    surEtat: (v) => { const b = document.getElementById('sable-jouer'); b.textContent = v ? '⏸ Pause' : '▶ Jouer'; b.classList.toggle('orange', v); },
    surPosition: (p) => {
      if (!sable.svg) return;
      curseurLecture(sable.svg).setAttribute('x', sable.rendu.mp.xCase(p));
      if (sable.lecteur.enLecture) suivreCurseur(document.getElementById('sable-portee'), sable.rendu.mp.xCase(p), reglages.zoom);
    },
    surEvenement: (i) => { if (sable.rendu) sable.rendu.groupes.forEach((g, k) => g.classList.toggle('joue', k === i)); }
  });
  document.getElementById('sable-jouer').addEventListener('click', () => sable.lecteur.basculer());
  document.getElementById('sable-stop').addEventListener('click', () => sable.lecteur.rembobiner());
  basculeur('sable-boucle', (v) => { sable.lecteur.boucle = v; });
  basculeur('sable-metro', (v) => { sable.lecteur.metronome = v; });
  const tempo = document.getElementById('sable-tempo');
  tempo.addEventListener('input', () => { sable.tempo = Number(tempo.value); document.getElementById('sable-tempo-val').textContent = tempo.value; sable.lecteur.tempoChange(); sauverBrouillon(); });
  document.getElementById('sable-mesure').addEventListener('change', (e) => changerMesure(Number(e.target.value)));
  document.getElementById('sable-titre').addEventListener('input', (e) => { sable.titre = e.target.value.slice(0, 40); sauverBrouillon(); });
  document.getElementById('sable-sauver-vite').addEventListener('click', garderComposition);
  // Raccourcis clavier (ordinateur) : Suppr, Ctrl+Z, Ctrl+Y
  document.addEventListener('keydown', (e) => {
    if (vueActuelle !== 'sable' || e.target.tagName === 'INPUT') return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); supprimerSelection(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); annulerSable(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); refaireSable(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); changerHauteur(1); }
    if (e.key === 'ArrowDown') { e.preventDefault(); changerHauteur(-1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); selectionVoisine(-1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); selectionVoisine(1); }
  });
  const brouillon = lire(CLES.brouillon, null);
  ouvrirComposition(brouillon || { id: null, titre: '', temps: 4, tempo: 90, mesures: 2, notes: [] });
}
