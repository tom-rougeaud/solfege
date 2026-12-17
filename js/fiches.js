/*
 * Projet : Solfax  ·  Version : 2.1.0  ·  Date : 17/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.5 (Anthropic)
 *
 * Module : fiches mémo imprimables (A4) : une par chapitre, plus les notes du sax et les durées.
 * L’impression n’affiche que la fiche (voir la feuille de style @media print).
 */

/* ===== SECTION : Liste des fiches ===== */

let ficheChoisie = 0;

// Construit la liste des fiches à partir du contenu pédagogique.
function listeFiches() {
  const l = CONTENU.chapitres.map(ch => ({ titre: ch.emoji + ' ' + ch.titre, construire: (z) => ficheChapitre(z, ch) }));
  l.push({ titre: '🎼 Toutes les notes', construire: ficheNotes });
  l.push({ titre: '🥁 Durées et silences', construire: ficheDurees });
  return l;
}

// Affiche la page des fiches : choix de la fiche, aperçu, bouton Imprimer.
function afficherFiches() {
  const c = document.getElementById('fiches-contenu');
  vider(c);
  const fiches = listeFiches();
  const barre = el('div', 'onglets');
  fiches.forEach((f, i) => {
    const b = bouton(f.titre, 'blanc petit', () => { ficheChoisie = i; afficherFiches(); });
    b.setAttribute('aria-pressed', i === ficheChoisie ? 'true' : 'false');
    barre.appendChild(b);
  });
  c.appendChild(barre);
  const l = el('div', 'ligne');
  l.appendChild(bouton('🖨️ Imprimer cette fiche', 'geant', imprimerFiche));
  c.appendChild(l);
  const apercu = el('div', 'fiche-a4');
  apercu.id = 'fiche-apercu';
  (fiches[ficheChoisie] || fiches[0]).construire(apercu);
  c.appendChild(apercu);
}

// Imprime la fiche affichée (copie dans une zone dédiée, seule visible à l’impression).
function imprimerFiche() {
  let zone = document.getElementById('zone-impression');
  if (!zone) { zone = el('div'); zone.id = 'zone-impression'; document.body.appendChild(zone); }
  vider(zone);
  zone.appendChild(document.getElementById('fiche-apercu').cloneNode(true));
  window.print();
}

/* ===== SECTION : Contenu des fiches ===== */

// En-tête commun : logo, titre, ligne pour le prénom.
function enteteFiche(z, titre, sousTitre) {
  const h = el('div', 'fiche-entete');
  const logo = svgEl('svg', { viewBox: '0 0 300 90', width: 120, height: 36, 'aria-hidden': 'true' });
  dessinerLogo(logo);
  h.appendChild(logo);
  const t = el('div');
  t.appendChild(el('h2', '', titre));
  if (sousTitre) t.appendChild(el('p', '', sousTitre));
  h.appendChild(t);
  h.appendChild(el('p', 'fiche-prenom', 'Prénom : ……………………'));
  z.appendChild(h);
}

// Petite portée avec des notes et leurs noms.
function porteeFiche(z, notes, opts) {
  const svg = svgEl('svg', { class: 'portee', role: 'img', 'aria-label': 'Portée' });
  dessinerNotesSimples(svg, notes, Object.assign({ noms: true, largeurMin: 300, espacement: 48 }, opts || {}));
  z.appendChild(svg);
  return svg;
}

// Pied de page (crédit).
function piedFiche(z) {
  z.appendChild(el('p', 'fiche-pied', APP_TITRE + ' · tom-rougeaud.github.io/solfege · Tom Rougeaud · CC BY-NC 4.0'));
}

// Fiche d’un chapitre : l’essentiel de chaque leçon, ses repères, et un petit exercice « À toi ».
function ficheChapitre(z, ch) {
  enteteFiche(z, ch.emoji + ' ' + ch.titre, ch.resume);
  const pool = new Set();
  const grille = el('div', 'fiche-grille');
  ch.sous.forEach(sc => sc.lecons.forEach(l => {
    if (l.defi || !l.tuto) return;
    const bloc = el('div', 'fiche-bloc');
    bloc.appendChild(el('h3', '', l.emoji + ' ' + l.titre));
    const ul = el('ul');
    l.tuto.lignes.forEach(t => ul.appendChild(colorer(el('li'), t)));
    bloc.appendChild(ul);
    if (l.tuto.montrer) {
      const notes = l.tuto.montrer.map(lireNote);
      notes.forEach(n => pool.add(JSON.stringify(n)));
      porteeFiche(bloc, notes.map(n => ({ p: n.p, a: n.a, d: 2 })), { espacement: 40 });
    }
    if (l.tuto.rythme) porteeFiche(bloc, l.tuto.rythme.map(d => ({ p: 34, d: d })), { noms: false });
    if (l.tuto.silences) porteeFiche(bloc, l.tuto.silences.map(d => ({ silence: true, d: d })), { noms: false });
    if (l.tuto.repere) bloc.appendChild(colorer(el('div', 'repere'), l.tuto.repere));
    grille.appendChild(bloc);
  }));
  z.appendChild(grille);
  // « À toi » : des notes du chapitre à nommer, avec des lignes pour écrire
  const notes = Array.from(pool).map(x => JSON.parse(x));
  if (notes.length >= 2) {
    const ex = el('div', 'fiche-bloc fiche-exo');
    ex.appendChild(el('h3', '', '✏️ À toi : écris le nom de chaque note'));
    const tirage = [];
    for (let i = 0; i < 6; i++) tirage.push(auHasard(notes, tirage[i - 1]));
    porteeFiche(ex, tirage.map(n => ({ p: n.p, a: n.a, d: 2 })), { noms: false, espacement: 56 });
    const lignes = el('div', 'fiche-reponses');
    tirage.forEach(() => lignes.appendChild(el('span', '', '…………')));
    ex.appendChild(lignes);
    z.appendChild(ex);
  }
  piedFiche(z);
}

// Fiche « toutes les notes » : la portée du Do grave au Si aigu, lignes, interlignes et phares.
function ficheNotes(z) {
  enteteFiche(z, '🎼 Toutes les notes du sax', 'Du Do grave au Si aigu, écrites pour saxophone alto');
  const b1 = el('div', 'fiche-bloc');
  b1.appendChild(el('h3', '', 'La gamme, du grave à l’aigu'));
  const toutes = []; for (let p = 28; p <= 41; p++) toutes.push({ p: p, d: 2 });
  porteeFiche(b1, toutes, { espacement: 34, largeurMin: 560 });
  z.appendChild(b1);
  const g = el('div', 'fiche-grille');
  [['Les lignes', [30, 32, 34, 36, 38], 'Mi – Sol – Si – Ré – Fa'], ['Les interlignes', [31, 33, 35, 37], 'Fa – La – Do – Mi'], ['Les 3 phares', [28, 32, 34], 'Do grave · Sol (clé de sol) · Si (ligne du milieu)']].forEach(([t, ps, txt]) => {
    const b = el('div', 'fiche-bloc');
    b.appendChild(el('h3', '', t));
    porteeFiche(b, ps.map(p => ({ p: p, d: 4 })));
    b.appendChild(colorer(el('div', 'repere'), txt));
    g.appendChild(b);
  });
  const d = el('div', 'fiche-bloc');
  d.appendChild(el('h3', '', 'Doigtés de base'));
  const ul = el('ul');
  ['Si : index gauche', 'La : index + majeur', 'Sol : index + majeur + annulaire', 'Fa : + index droit', 'Mi : + index et majeur droits', 'Ré : les six doigts', 'Do grave : + petit doigt droit', 'Aigus : + clé d’octave (pouce)']
    .forEach(t => ul.appendChild(colorer(el('li'), t)));
  d.appendChild(ul); g.appendChild(d);
  z.appendChild(g);
  piedFiche(z);
}

// Fiche « durées et silences ».
function ficheDurees(z) {
  enteteFiche(z, '🥁 Durées et silences', 'Combien de temps dure chaque note ?');
  const g = el('div', 'fiche-grille');
  const b1 = el('div', 'fiche-bloc');
  b1.appendChild(el('h3', '', 'Les notes'));
  porteeFiche(b1, DUREES.map(x => ({ p: 34, d: x.d })), { noms: false, espacement: 46 });
  const ul1 = el('ul'); DUREES.forEach(x => ul1.appendChild(colorer(el('li'), x.nom + ' = ' + x.temps))); b1.appendChild(ul1);
  const b2 = el('div', 'fiche-bloc');
  b2.appendChild(el('h3', '', 'Les silences'));
  porteeFiche(b2, DUREES.map(x => ({ silence: true, d: x.d })), { noms: false, espacement: 46 });
  const ul2 = el('ul'); DUREES.forEach(x => ul2.appendChild(colorer(el('li'), x.silence + ' = ' + x.temps))); b2.appendChild(ul2);
  g.appendChild(b1); g.appendChild(b2);
  z.appendChild(g);
  const b3 = el('div', 'fiche-bloc');
  b3.appendChild(el('h3', '', 'Les altérations'));
  porteeFiche(b3, [{ p: 31, a: 1, d: 4 }, { p: 34, a: -1, d: 4 }]);
  ['♯ dièse : un demi-ton plus aigu', '♭ bémol : un demi-ton plus grave', '♮ bécarre : annule le dièse ou le bémol'].forEach(t => b3.appendChild(colorer(el('p'), t)));
  z.appendChild(b3);
  piedFiche(z);
}
