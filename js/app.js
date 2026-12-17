/*
 * Projet : Solfax  ·  Version : 2.1.0  ·  Date : 17/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.5 (Anthropic)
 *
 * Module : navigation, accueil, mascotte, réglages, fenêtres, installation (PWA), démarrage.
 */

/* ===== SECTION : Navigation ===== */

const TITRES = {
  bienvenue: '', accueil: '', fiches: 'FICHES MÉMO', parcours: 'PARCOURS', tuto: 'LEÇON', exo: 'EXERCICE', fin: 'BRAVO',
  defis: 'DÉFIS', voix: 'À VOIX HAUTE', morceaux: 'MORCEAUX', lecteur: 'LECTEUR', oreille: 'À L’OREILLE', sable: 'COMPOSITEUR',
  accordeur: 'SAX LIBRE', reperes: 'REPÈRES', reglages: 'RÉGLAGES', apropos: 'À PROPOS', confidentialite: 'CONFIDENTIALITÉ'
};
// Écrans principaux (sans bouton retour) et écran parent des autres
const PRINCIPAUX = ['accueil', 'parcours', 'morceaux', 'sable', 'bienvenue'];
const PARENTS = { tuto: 'parcours', fin: 'parcours', lecteur: 'morceaux', confidentialite: 'apropos', fiches: 'reperes' };
let vueActuelle = null;
let dernierEcranHorsJeu = 'accueil';

// Affiche un écran et prépare son contenu.
function montrerVue(nom) {
  if (TITRES[nom] === undefined) nom = 'accueil';
  // On quitte proprement l’écran précédent (sons, micro, voix)
  if (vueActuelle === 'lecteur' && nom !== 'lecteur') { if (lecture.lecteur) lecture.lecteur.arreter(); arreterSuiviSax(); }
  if (vueActuelle === 'sable' && nom !== 'sable' && sable.lecteur) sable.lecteur.arreter();
  if (vueActuelle === 'voix' && nom !== 'voix') arreterVoix(false);
  if (['oreille', 'accordeur'].includes(vueActuelle) && nom !== vueActuelle) arreterMicro();
  if (vueActuelle === 'exo' && nom !== 'exo' && session) { arreterTout(); session = null; document.body.classList.remove('plein-jeu'); }
  document.querySelectorAll('main > .vue').forEach(v => v.classList.add('masque'));
  document.getElementById('vue-' + nom).classList.remove('masque');
  vueActuelle = nom;
  if (nom !== 'exo' && nom !== 'fin') dernierEcranHorsJeu = nom;
  document.getElementById('titre-vue').textContent = TITRES[nom];
  document.getElementById('btn-retour').classList.toggle('masque', PRINCIPAUX.includes(nom));
  document.querySelectorAll('#nav-bas button[data-vue]').forEach(b => {
    if (b.dataset.vue === nom || (PARENTS[nom] && b.dataset.vue === PARENTS[nom])) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  ['menu-plus', 'fenetre-installation', 'fenetre-ouvrir'].forEach(fermerFenetre);
  window.scrollTo(0, 0);
  const preparer = {
    accueil: afficherAccueil, parcours: afficherParcours, defis: afficherDefis, voix: afficherVoix, morceaux: afficherMorceaux,
    oreille: afficherOreille, sable: dessinerSable, accordeur: afficherAccordeur, reperes: afficherReperes, reglages: afficherReglages, fiches: afficherFiches,
    apropos: () => { document.getElementById('version-app').textContent = APP_VERSION; }
  };
  if (preparer[nom] && !(nom === 'oreille' && oreille.enCours)) preparer[nom]();
  afficherPuces();
}

// Bouton retour : vers l’écran parent ou l’accueil.
function retour() {
  if (vueActuelle === 'oreille' && document.querySelector('#oreille-contenu .paves')) { afficherOreille(); return; }
  montrerVue(PARENTS[vueActuelle] || 'accueil');
}

/* ===== SECTION : Logo « Solfax » (le S est un saxophone stylisé) ===== */

// Dessine le logo dans un SVG de 300 × 90.
function dessinerLogo(svg) {
  vider(svg);
  // Le saxophone en forme de S (dessin original, texte SVG statique sans donnée saisie)
  svg.insertAdjacentHTML('beforeend', '<g stroke-linecap="round" fill="none"><path d="M47 9 C 36 3, 16 6, 15 22" stroke="#e0a800" stroke-width="9"/><path d="M47 9 C 36 3, 16 6, 15 22" stroke="#ffc800" stroke-width="5"/><path d="M15 22 C 13 40, 46 38, 47 58 C 48 74, 38 82, 26 80" stroke="#e0a800" stroke-width="15"/><path d="M15 22 C 13 40, 46 38, 47 58 C 48 74, 38 82, 26 80" stroke="#ffc800" stroke-width="10"/></g><path d="M28 87 C 14 86, 4 76, 1 60 L 19 57 C 19 68, 24 72, 30 73 Z" fill="#ffc800" stroke="#e0a800" stroke-width="2.5" stroke-linejoin="round"/><ellipse cx="10" cy="58.5" rx="9.5" ry="3.2" fill="#e0a800" transform="rotate(-9 10 58.5)"/><rect x="45" y="5" width="12" height="7" rx="2.5" fill="#3c3c3c" transform="rotate(12 51 8)"/><g fill="#fff" stroke="#e0a800" stroke-width="1.2"><circle cx="20" cy="34" r="2.6"/><circle cx="30" cy="40" r="2.6"/><circle cx="39" cy="46" r="2.6"/><circle cx="45" cy="57" r="2.6"/><circle cx="43" cy="68" r="2.6"/></g>');
  const t = svgEl('text', { x: 58, y: 74, 'font-family': 'Chewy, sans-serif', 'font-size': 74, fill: '#58cc02' });
  t.textContent = 'olfax';
  svg.appendChild(t);
}

/* ===== SECTION : Mascotte « Croche » (dessin original) ===== */

// Dessine la mascotte : une croche verte souriante. humeur : joie, normal, triste.
function dessinerMascotte(svg, humeur) {
  vider(svg);
  svg.appendChild(svgEl('ellipse', { cx: 44, cy: 70, rx: 26, ry: 20, fill: '#58cc02', transform: 'rotate(-18 44 70)' }));
  svg.appendChild(svgEl('ellipse', { cx: 44, cy: 76, rx: 22, ry: 10, fill: '#58a700', opacity: 0.35, transform: 'rotate(-18 44 76)' }));
  svg.appendChild(svgEl('rect', { x: 64, y: 10, width: 7, height: 60, rx: 3.5, fill: '#58a700' }));
  svg.appendChild(svgEl('path', { d: 'M70 12 q22 8 20 30 q-6 -14 -20 -12 z', fill: '#58a700' }));
  // Yeux
  [32, 52].forEach(x => {
    svg.appendChild(svgEl('ellipse', { cx: x, cy: 64, rx: 6.5, ry: 8, fill: '#fff' }));
    svg.appendChild(svgEl('circle', { cx: x + 1.5, cy: humeur === 'triste' ? 67 : 64, r: 3.6, fill: '#3c3c3c' }));
    svg.appendChild(svgEl('circle', { cx: x + 3, cy: 62, r: 1.2, fill: '#fff' }));
  });
  // Bouche selon l’humeur
  const bouche = humeur === 'triste' ? 'M33 84 q9 -6 18 0' : (humeur === 'joie' ? 'M31 77 q11 12 22 0 z' : 'M33 79 q9 7 18 0');
  svg.appendChild(svgEl('path', { d: bouche, fill: humeur === 'joie' ? '#ea2b2b' : 'none', stroke: '#3c3c3c', 'stroke-width': 2.4, 'stroke-linecap': 'round' }));
  if (humeur === 'joie') {
    svg.appendChild(svgEl('circle', { cx: 24, cy: 74, r: 4, fill: '#ff9db0', opacity: 0.7 }));
    svg.appendChild(svgEl('circle', { cx: 60, cy: 72, r: 4, fill: '#ff9db0', opacity: 0.7 }));
  }
}

/* ===== SECTION : Accueil ===== */

// Écran d’accueil : salut, objectif du jour, bouton « Continuer ».
function afficherAccueil() {
  dessinerMascotte(document.getElementById('mascotte-accueil'), 'joie');
  const h = new Date().getHours();
  const salut = h < 12 ? 'Bonjour' : (h < 18 ? 'Salut' : 'Bonsoir');
  const serie = serieActuelle();
  document.getElementById('accueil-salut').textContent = salut + (reglages.prenom ? ' ' + reglages.prenom : '') + ' ! ' + (serie > 1 ? '🔥 ' + serie + ' jours d’affilée, continue !' : accord('Prêt', 'Prête', 'Prêt(e)') + ' pour un peu de musique ?');
  const auj = progres.jour.date === aujourdHui() ? progres.jour.xp : 0;
  document.getElementById('accueil-objectif-texte').textContent = '🎯 Objectif du jour : ' + Math.min(auj, reglages.objectifJour) + ' / ' + reglages.objectifJour + ' XP';
  document.getElementById('accueil-objectif').style.width = Math.min(100, 100 * auj / reglages.objectifJour) + '%';
  const i = prochaineLecon();
  const btn = document.getElementById('btn-continuer');
  btn.textContent = '▶ ' + (Object.keys(progres.lecons).length ? 'Continuer : ' : 'Commencer : ') + LECONS[i].lecon.titre;
  btn.onclick = () => ouvrirLecon(i);
}

/* ===== SECTION : Bienvenue (première ouverture) ===== */

// Prépare l’écran de bienvenue.
function preparerBienvenue() {
  dessinerMascotte(document.getElementById('mascotte-bienvenue'), 'joie');
  document.querySelectorAll('#vue-bienvenue [data-main]').forEach(b => b.addEventListener('click', () => {
    reglages.main = b.dataset.main;
    document.querySelectorAll('#vue-bienvenue [data-main]').forEach(x => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
  }));
  document.querySelectorAll('#vue-bienvenue [data-genre]').forEach(b => b.addEventListener('click', () => {
    reglages.genre = b.dataset.genre;
    document.querySelectorAll('#vue-bienvenue [data-genre]').forEach(x => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
  }));
  document.getElementById('btn-commencer').addEventListener('click', () => {
    const champ = document.getElementById('saisie-prenom');
    const p = champ.value.trim().replace(/\s+/g, ' ').slice(0, 20);
    if (!p) { champ.focus(); toast('Écris ton prénom ou un surnom 🙂'); return; }
    reglages.prenom = p;
    sauverReglages();
    assurerAudio();
    chargerInstrument(reglages.instrument);
    montrerVue('accueil');
  });
}

/* ===== SECTION : Réglages ===== */

// Construit la page des réglages.
let ongletReglage = 0;
function afficherReglages() {
  const c = document.getElementById('reglages-contenu');
  vider(c);
  // Onglets : une seule carte visible à la fois (pas de longue page)
  const noms = ['🙂 Toi', '🔊 Sons', '🎤 Micro', '👁️ Affichage', '💾 Données'];
  const barre = el('div', 'onglets');
  noms.forEach((n, i) => { const b = bouton(n, 'blanc petit', () => { ongletReglage = i; afficherReglages(); }); b.setAttribute('aria-pressed', i === ongletReglage ? 'true' : 'false'); barre.appendChild(b); });
  c.appendChild(barre);
  let compteur = 0;
  const carte = (titre) => { const k = el('div', 'carte'); k.appendChild(el('h3', '', titre)); if (compteur++ === ongletReglage) c.appendChild(k); return k; };

  // Toi
  const toi = carte('Toi');
  const lab = el('label', 'champ', 'Prénom ou surnom'); lab.htmlFor = 'reg-prenom'; toi.appendChild(lab);
  const prenom = el('input'); prenom.type = 'text'; prenom.id = 'reg-prenom'; prenom.maxLength = 20; prenom.autocomplete = 'off'; prenom.spellcheck = false; prenom.value = reglages.prenom;
  prenom.addEventListener('change', () => { reglages.prenom = prenom.value.trim().slice(0, 20); sauverReglages(); });
  toi.appendChild(prenom);
  toi.appendChild(el('p', 'champ', 'Tu es…'));
  const trio = el('div', 'trio');
  [['g', '👦 Un garçon'], ['f', '👧 Une fille'], ['a', '🙂 Autre']].forEach(([v, t]) => {
    const b = bouton(t, 'blanc', () => { reglages.genre = v; sauverReglages(); afficherReglages(); });
    b.setAttribute('aria-pressed', reglages.genre === v ? 'true' : 'false'); trio.appendChild(b);
  });
  toi.appendChild(trio);
  toi.appendChild(el('p', 'consigne-sable', 'Sert seulement à accorder les mots (« prêt », « prête » ou « prêt(e) »).'));
  toi.appendChild(el('p', 'champ', 'Main avec laquelle tu écris'));
  const duo = el('div', 'duo');
  [['droite', '✋ Droite'], ['gauche', '🤚 Gauche']].forEach(([v, t]) => {
    const b = bouton(t, 'blanc', () => { reglages.main = v; sauverReglages(); afficherReglages(); });
    b.setAttribute('aria-pressed', reglages.main === v ? 'true' : 'false'); duo.appendChild(b);
  });
  toi.appendChild(duo);
  toi.appendChild(caseACocher('Petits sons de victoire et d’erreur', 'sonsJeu'));
  toi.appendChild(caseACocher('Vibrations (téléphone)', 'vibrations'));
  const obj = el('label', 'champ', 'Objectif du jour');
  const sel = el('select'); sel.setAttribute('aria-label', 'Objectif du jour');
  [[10, 'Tranquille : 10 XP'], [30, 'Normal : 30 XP'], [50, 'Sérieux : 50 XP'], [100, 'Intense : 100 XP']].forEach(([v, t]) => { const o = el('option', '', t); o.value = v; o.selected = reglages.objectifJour === v; sel.appendChild(o); });
  sel.addEventListener('change', () => { reglages.objectifJour = Number(sel.value); sauverReglages(); });
  toi.appendChild(obj); toi.appendChild(sel);

  // Sons
  const sons = carte('Sons');
  const lInstr = el('label', 'champ', 'Instrument'); sons.appendChild(lInstr);
  const instr = el('select'); instr.setAttribute('aria-label', 'Instrument');
  remplirInstruments(instr);
  instr.addEventListener('change', () => changerInstrument(instr.value));
  sons.appendChild(instr);
  const lt = el('div', 'ligne');
  lt.appendChild(bouton('🔊 Tester (gamme)', 'bleu petit', () => { assurerAudio(); chargerInstrument(reglages.instrument).then(() => jouerSuite(['do4', 're4', 'mi4', 'fa4', 'sol4', 'la4', 'si4', 'do5'].map(lireNote), 140)); }));
  sons.appendChild(lt);
  sons.appendChild(curseur('Volume', 0, 1, 0.05, reglages.volume, (v) => { reglages.volume = v; changerVolume(v); }));
  sons.appendChild(caseACocher('Son réel du sax alto (une sixte plus grave que la note écrite)', 'transposer'));
  sons.appendChild(el('p', 'consigne-sable', 'Activé : l’appli sonne comme ton sax alto (pour jouer ensemble). Désactivé : les notes sonnent comme écrites (piano, voix).'));
  // Importer son propre son
  sons.appendChild(el('p', 'champ', 'Ton propre son (fichier audio d’une seule note)'));
  sons.appendChild(el('p', 'consigne-sable', 'Choisis l’instrument au-dessus, puis la note jouée dans ton fichier (son réel), puis le fichier. Le son reste sur l’appareil et n’est pas gardé après fermeture.'));
  const refSel = el('select'); refSel.setAttribute('aria-label', 'Note du fichier');
  for (let m = 48; m <= 84; m++) { const n = noteDuMidi(m); const o = el('option', '', nomNote(n.p, n.a) + Math.floor(m / 12 - 1) + ' (son réel)'); o.value = m; o.selected = m === 60; refSel.appendChild(o); }
  sons.appendChild(refSel);
  const fichier = el('input'); fichier.type = 'file'; fichier.accept = 'audio/*'; fichier.className = 'masque';
  fichier.addEventListener('change', async () => {
    try { await importerSon(reglages.instrument, fichier.files[0], Number(refSel.value)); toast('🎵 Ton son est utilisé pour : ' + INSTRUMENTS[reglages.instrument].nom, 'bon'); afficherReglages(); }
    catch (e) { toast(e.message || 'Ce fichier audio n’est pas lisible.', 'erreur'); }
    fichier.value = '';
  });
  const lf = el('div', 'ligne');
  lf.appendChild(bouton('📁 Choisir un fichier audio', 'blanc petit', () => fichier.click()));
  if (sonsImportes[reglages.instrument]) lf.appendChild(bouton('↩ Revenir au son de base', 'blanc petit', () => { retirerSonImporte(reglages.instrument); afficherReglages(); }));
  sons.appendChild(lf); sons.appendChild(fichier);

  // Micro
  const mic = carte('Micro (saxophone)');
  mic.appendChild(curseur('Sensibilité', 1, 10, 1, Math.round(11 - reglages.sensibilite * 1000 / 4), (v) => { reglages.sensibilite = (11 - v) * 4 / 1000; }));
  mic.appendChild(el('p', 'consigne-sable', 'Plus la sensibilité est haute, plus les sons faibles sont entendus. Baisse-la si le bruit de la pièce est détecté.'));

  // Affichage
  const aff = carte('Affichage');
  aff.appendChild(curseur('Taille du texte et des portées', 0.85, 1.4, 0.05, reglages.zoom, (v) => { reglages.zoom = v; appliquerZoom(); }));
  aff.appendChild(caseACocher('Noms sous les notes dans le lecteur', 'nomsSousNotes'));
  aff.appendChild(caseACocher('Toutes les leçons ouvertes (pour l’enseignant(e) ou pour réviser)', 'toutDebloquer'));

  // Données
  const don = carte('Mes données');
  don.appendChild(el('p', 'consigne-sable', 'Tout est gardé sur cet appareil. Exporte un fichier pour changer d’appareil ou faire une sauvegarde.'));
  const ld = el('div', 'ligne');
  ld.appendChild(bouton('📤 Exporter mes données', 'blanc petit', exporterDonnees));
  const imp = el('input'); imp.type = 'file'; imp.accept = '.json,application/json'; imp.className = 'masque';
  imp.addEventListener('change', async () => { if (await importerDonnees(imp.files[0])) { afficherReglages(); } imp.value = ''; });
  ld.appendChild(bouton('📥 Importer', 'blanc petit', () => imp.click()));
  ld.appendChild(bouton('🗑️ Effacer mes données', 'rouge petit', () => {
    if (!confirm('Effacer ton prénom, ta progression et tes morceaux sur cet appareil ? Cette action est définitive.')) return;
    effacerDonnees(); appliquerZoom(); afficherPuces();
    toast('Données effacées.');
    montrerVue('bienvenue');
  }));
  don.appendChild(ld); don.appendChild(imp);
  const li = el('div', 'ligne');
  li.appendChild(bouton('📲 Installer l’appli', 'bleu petit', ouvrirInstallation));
  li.appendChild(bouton('🔒 Confidentialité', 'blanc petit', () => montrerVue('confidentialite')));
  don.appendChild(li);
}

// Case à cocher liée à un réglage booléen.
function caseACocher(texte, cle) {
  const l = el('label', 'ligne');
  const cb = el('input'); cb.type = 'checkbox'; cb.checked = !!reglages[cle];
  cb.style.width = '24px'; cb.style.height = '24px';
  cb.addEventListener('change', () => { reglages[cle] = cb.checked; sauverReglages(); });
  l.appendChild(cb); l.appendChild(el('span', '', texte));
  return l;
}

// Curseur lié à une valeur numérique.
function curseur(texte, min, max, pas, valeur, surChange) {
  const l = el('label', 'reglage');
  l.appendChild(el('span', '', texte + ' '));
  const r = el('input'); r.type = 'range'; r.min = min; r.max = max; r.step = pas; r.value = valeur; r.style.width = '100%';
  r.setAttribute('aria-label', texte);
  r.addEventListener('input', () => surChange(Number(r.value)));
  r.addEventListener('change', sauverReglages);
  l.appendChild(r);
  return l;
}

/* ===== SECTION : Fenêtres (menu, installation, ouvrir) ===== */

let elementAvantFenetre = null;

// Ouvre une fenêtre accessible (focus piégé, Échap pour fermer).
function ouvrirFenetre(id) {
  elementAvantFenetre = document.activeElement;
  const f = document.getElementById(id);
  f.classList.remove('masque');
  const premier = f.querySelector('button, input, select');
  if (premier) premier.focus();
}

// Ferme une fenêtre et rend le focus.
function fermerFenetre(id) {
  const f = document.getElementById(id);
  if (!f || f.classList.contains('masque')) return;
  f.classList.add('masque');
  if (elementAvantFenetre && elementAvantFenetre.focus) elementAvantFenetre.focus();
}

// Garde le focus clavier dans la fenêtre ouverte, et Échap ferme.
function gererClavierFenetres(e) {
  const ouverte = Array.from(document.querySelectorAll('.fond-fenetre')).find(f => !f.classList.contains('masque'));
  if (!ouverte) return;
  if (e.key === 'Escape') { fermerFenetre(ouverte.id); return; }
  if (e.key !== 'Tab') return;
  const focusables = Array.from(ouverte.querySelectorAll('button, input, select, a[href]')).filter(x => !x.classList.contains('masque') && x.offsetParent !== null);
  if (!focusables.length) return;
  const premier = focusables[0], dernier = focusables[focusables.length - 1];
  if (e.shiftKey && document.activeElement === premier) { e.preventDefault(); dernier.focus(); }
  else if (!e.shiftKey && document.activeElement === dernier) { e.preventDefault(); premier.focus(); }
}

/* ===== SECTION : Installation (PWA) et plein écran ===== */

let inviteInstallation = null;
let majDemandee = false;

// L’appli tourne-t-elle déjà comme une appli installée ?
function estInstallee() {
  return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
}

// iPhone ou iPad (y compris iPad qui se présente comme un Mac).
function estIOS() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

// Ouvre la fenêtre d’installation avec les étapes adaptées à l’appareil.
function ouvrirInstallation() {
  if (estInstallee()) { toast('L’appli est déjà installée 👍'); return; }
  document.getElementById('etapes-ios').classList.toggle('masque', !estIOS());
  document.getElementById('btn-installer').classList.toggle('masque', estIOS() || !inviteInstallation);
  document.getElementById('etapes-autre').classList.toggle('masque', estIOS() || !!inviteInstallation);
  fermerFenetre('menu-plus');
  ouvrirFenetre('fenetre-installation');
}

// Propose l’installation au bon moment (après une réussite), si l’élève ne l’a pas refusée.
function proposerInstallation() {
  if (estInstallee() || session || vueActuelle !== 'fin') return;
  const choix = lire(CLES.installation, null);
  if (choix === 'jamais') return;
  if (typeof choix === 'number' && Date.now() < choix) return;
  if (!inviteInstallation && !estIOS()) return;
  ouvrirInstallation();
}

// Bascule le plein écran (bouton masqué si l’appareil ne le permet pas, comme l’iPhone).
function basculerPleinEcran() {
  const d = document, e = d.documentElement;
  try {
    if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
    else (e.requestFullscreen || e.webkitRequestFullscreen).call(e);
  } catch (err) { toast('Plein écran impossible ici : installe l’appli sur l’écran d’accueil.'); }
}

// Enregistre le service worker (hors ligne) et prévient quand une nouvelle version est prête.
function enregistrerServiceWorker() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  navigator.serviceWorker.register('sw.js').then(reg => {
    const surveiller = (w) => {
      if (!w) return;
      w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) montrerMaj(reg); });
    };
    if (reg.waiting && navigator.serviceWorker.controller) montrerMaj(reg);
    reg.addEventListener('updatefound', () => surveiller(reg.installing));
  }).catch(() => { /* hors ligne indisponible : l’appli marche quand même */ });
  // On recharge seulement après un appui sur « Mettre à jour » (pas lors de la toute première installation)
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (majDemandee) { majDemandee = false; location.reload(); } });
}

// Bandeau « Nouvelle version » : les données de l’élève sont gardées.
function montrerMaj(reg) {
  const b = document.getElementById('maj-dispo');
  b.classList.remove('masque');
  document.getElementById('btn-maj').onclick = () => { majDemandee = true; if (reg.waiting) reg.waiting.postMessage('activer'); b.classList.add('masque'); };
}

/* ===== SECTION : Entrée et Espace = bouton principal ===== */

// Bouton principal de l’écran affiché (celui que valident Entrée et Espace), ou null.
function boutonPrincipal() {
  const visible = (b) => b && !b.disabled && b.offsetParent !== null && !b.classList.contains('masque');
  if (vueActuelle === 'exo') {
    const r = document.getElementById('exo-retour');
    if (!r.classList.contains('masque')) return document.getElementById('btn-exo-continuer');
    const p = document.querySelector('#exo-zone [data-principal]');
    return visible(p) ? p : null;
  }
  const ids = { tuto: 'btn-tuto-go', accueil: 'btn-continuer', bienvenue: 'btn-commencer', lecteur: 'lect-jouer', sable: 'sable-jouer', voix: 'voix-go' };
  if (ids[vueActuelle]) { const b = document.getElementById(ids[vueActuelle]); return visible(b) ? b : null; }
  const p = document.querySelector('#vue-' + vueActuelle + ' [data-principal]');
  return visible(p) ? p : null;
}

// Entrée ou Espace : appuie sur le bouton principal (sauf pendant une saisie ou une fenêtre ouverte).
function gererTouchePrincipale(e) {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (Array.from(document.querySelectorAll('.fond-fenetre')).some(f => !f.classList.contains('masque'))) return;
  const cible = e.target;
  const saisie = cible && (cible.tagName === 'INPUT' && cible.type !== 'checkbox' && cible.type !== 'range' || cible.tagName === 'TEXTAREA' || cible.tagName === 'SELECT');
  if (saisie && !(e.key === 'Enter' && vueActuelle === 'bienvenue')) return;
  // Espace sert à taper le rythme pendant l’exercice de rythme
  if (e.key === ' ' && vueActuelle === 'exo' && document.querySelector('#exo-zone .gros-tap:not(:disabled)')) return;
  const b = boutonPrincipal();
  if (!b) return;
  // Dans les écrans à outils, un bouton choisi au clavier garde son propre effet
  if (cible && cible.tagName === 'BUTTON' && cible !== b && !['exo', 'tuto', 'fin', 'accueil', 'bienvenue'].includes(vueActuelle)) return;
  e.preventDefault();
  b.click();
}

/* ===== SECTION : Démarrage ===== */

// Message clair en cas d’erreur imprévue (sans détail technique).
function gererErreurs() {
  let derniere = 0;
  const montrer = () => { if (Date.now() - derniere > 4000) { derniere = Date.now(); toast('Un problème est survenu, recommence.', 'erreur'); } };
  window.addEventListener('error', montrer);
  window.addEventListener('unhandledrejection', montrer);
}

// Branche tout et affiche le premier écran.
function demarrer() {
  gererErreurs();
  chargerDonnees();
  chargerContenu();
  appliquerZoom();
  afficherPuces();
  // Navigation
  document.querySelectorAll('[data-vue]').forEach(b => b.addEventListener('click', () => {
    if (b.classList.contains('tuile') || b.closest('#menu-plus') || b.closest('#nav-bas') || b.closest('.vue')) montrerVue(b.dataset.vue);
  }));
  document.getElementById('btn-retour').addEventListener('click', retour);
  document.getElementById('btn-plus').addEventListener('click', () => ouvrirFenetre('menu-plus'));
  document.querySelectorAll('.fond-fenetre .fermer').forEach(b => b.addEventListener('click', () => fermerFenetre(b.closest('.fond-fenetre').id)));
  document.querySelectorAll('.fond-fenetre').forEach(f => f.addEventListener('click', (e) => { if (e.target === f) fermerFenetre(f.id); }));
  document.addEventListener('keydown', gererClavierFenetres);
  document.addEventListener('keydown', gererTouchePrincipale);
  dessinerLogo(document.getElementById('logo-entete'));
  // Version prof : tout est débloqué, badge visible
  if (MODE_PROF) { reglages.toutDebloquer = true; document.getElementById('badge-prof').classList.remove('masque'); document.title = 'Solfax – version prof'; }
  document.getElementById('btn-exo-quitter').addEventListener('click', quitterSession);
  // Installation
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); inviteInstallation = e; });
  window.addEventListener('appinstalled', () => { inviteInstallation = null; fermerFenetre('fenetre-installation'); toast('Appli installée 🎉', 'bon'); });
  document.getElementById('btn-installer').addEventListener('click', async () => {
    if (!inviteInstallation) return;
    inviteInstallation.prompt();
    try { await inviteInstallation.userChoice; } catch (e) { /* choix annulé */ }
    inviteInstallation = null;
    fermerFenetre('fenetre-installation');
  });
  document.getElementById('btn-plus-tard').addEventListener('click', () => { ecrire(CLES.installation, Date.now() + 3 * 86400000); fermerFenetre('fenetre-installation'); });
  document.getElementById('btn-ne-plus').addEventListener('click', () => { ecrire(CLES.installation, 'jamais'); fermerFenetre('fenetre-installation'); });
  document.getElementById('btn-installer-menu').addEventListener('click', ouvrirInstallation);
  document.getElementById('btn-installer-apropos').addEventListener('click', ouvrirInstallation);
  const pe = document.getElementById('btn-plein-ecran');
  if (!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen)) pe.classList.add('masque');
  pe.addEventListener('click', () => { fermerFenetre('menu-plus'); basculerPleinEcran(); });
  // Pause du son si l’appli passe en arrière-plan
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    if (lecture.lecteur) lecture.lecteur.arreter();
    if (sable.lecteur) sable.lecteur.arreter();
  });
  // Modules
  preparerBienvenue();
  initLecteur();
  initSable();
  enregistrerServiceWorker();
  montrerVue(reglages.prenom ? 'accueil' : 'bienvenue');
}

document.addEventListener('DOMContentLoaded', demarrer);
