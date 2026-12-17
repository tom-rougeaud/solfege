/*
 * Projet : Solfège Sax  ·  Version : 2.0.0  ·  Date : 17/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.5 (Anthropic)
 *
 * Module : micro.
 * 1) Détection de la note jouée au saxophone (algorithme YIN), analysée sur l’appareil, sans enregistrement.
 * 2) Reconnaissance des noms de notes dits à voix haute (API vocale du navigateur), en continu :
 *    seuls les noms de notes sont retenus, tous les autres mots et bruits sont ignorés.
 */

/* ===== SECTION : Détection de hauteur (saxophone) ===== */

// Fréquences cherchées : de 110 Hz (sous le ré♭ grave du sax alto) à 1300 Hz
const FREQ_MIN = 110, FREQ_MAX = 1300;
// Seuil de YIN : plus petit = plus exigeant sur la netteté du son
const SEUIL_YIN = 0.15;
// Nombre d’analyses identiques d’affilée pour valider une note (≈ 0,13 s)
const IMAGES_STABLES = 4;

const micro = { flux: null, analyseur: null, tampon: null, actif: false, rappel: null, derniere: null, compte: 0, image: 0 };

// Estime la fréquence fondamentale d’un tampon audio (YIN) ; renvoie -1 si le son n’est pas net.
function detecterFrequence(buf, sr) {
  const tauMin = Math.floor(sr / FREQ_MAX), tauMax = Math.min(Math.floor(sr / FREQ_MIN), Math.floor(buf.length / 2) - 1);
  const W = buf.length - tauMax;
  const d = new Float32Array(tauMax + 1);
  for (let tau = 1; tau <= tauMax; tau++) {
    let s = 0;
    for (let i = 0; i < W; i++) { const x = buf[i] - buf[i + tau]; s += x * x; }
    d[tau] = s;
  }
  // Différence normalisée cumulée : évite de confondre une note avec son octave
  let cumul = 0, tau = -1;
  const dn = new Float32Array(tauMax + 1);
  dn[0] = 1;
  for (let t = 1; t <= tauMax; t++) { cumul += d[t]; dn[t] = cumul ? d[t] * t / cumul : 1; }
  for (let t = tauMin; t <= tauMax; t++) {
    if (dn[t] < SEUIL_YIN) { while (t + 1 <= tauMax && dn[t + 1] < dn[t]) t++; tau = t; break; }
  }
  if (tau < 0) return -1;
  // Interpolation parabolique pour une fréquence plus précise
  const a = dn[tau - 1] || dn[tau], b = dn[tau], c = dn[tau + 1] || dn[tau];
  const decal = (a + c - 2 * b) ? (a - c) / (2 * (a + c - 2 * b)) : 0;
  return sr / (tau + decal);
}

// Allume le micro et appelle rappel({midiEcrit, cents, stable, volume}) à chaque analyse.
async function demarrerMicro(rappel) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Le micro n’est pas disponible dans ce navigateur.');
  const c = assurerAudio();
  if (!c) throw new Error('Audio indisponible.');
  arreterMicro();
  // Pas de réduction de bruit : elle abîme les sons tenus des instruments
  micro.flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const source = c.createMediaStreamSource(micro.flux);
  micro.analyseur = c.createAnalyser();
  micro.analyseur.fftSize = 2048;
  source.connect(micro.analyseur);
  micro.tampon = new Float32Array(micro.analyseur.fftSize);
  micro.actif = true; micro.rappel = rappel; micro.derniere = null; micro.compte = 0;
  boucleMicro();
}

// Analyse le son en continu tant que le micro est actif.
function boucleMicro() {
  if (!micro.actif) return;
  // Une analyse sur deux images : assez rapide, et plus léger pour les vieux téléphones
  micro.saut = !micro.saut;
  if (micro.saut) { micro.image = requestAnimationFrame(boucleMicro); return; }
  micro.analyseur.getFloatTimeDomainData(micro.tampon);
  let rms = 0;
  for (let i = 0; i < micro.tampon.length; i++) rms += micro.tampon[i] * micro.tampon[i];
  rms = Math.sqrt(rms / micro.tampon.length);
  let info = { volume: rms, midiEcrit: null, cents: 0, stable: false };
  // Porte de bruit : en dessous du seuil, on considère que personne ne joue
  if (rms >= reglages.sensibilite) {
    const f = detecterFrequence(micro.tampon, ctxAudio.sampleRate);
    if (f > 0) {
      const midiReel = 69 + 12 * Math.log2(f / 440);
      const arrondi = Math.round(midiReel);
      const ecrit = reglages.transposer ? arrondi + DECALAGE_ALTO : arrondi;
      micro.compte = (micro.derniere === ecrit) ? micro.compte + 1 : 1;
      micro.derniere = ecrit;
      info = { volume: rms, midiEcrit: ecrit, cents: Math.round((midiReel - arrondi) * 100), stable: micro.compte >= IMAGES_STABLES };
    } else { micro.compte = 0; micro.derniere = null; }
  } else { micro.compte = 0; micro.derniere = null; }
  if (micro.rappel) micro.rappel(info);
  micro.image = requestAnimationFrame(boucleMicro);
}

// Éteint le micro (le voyant rouge du navigateur disparaît).
function arreterMicro() {
  micro.actif = false;
  cancelAnimationFrame(micro.image);
  if (micro.flux) micro.flux.getTracks().forEach(t => t.stop());
  micro.flux = null; micro.rappel = null;
}

/* ===== SECTION : Reconnaissance vocale des noms de notes ===== */

// Mots entendus → rang de la note (0 = do … 6 = si). Comprend les homophones fréquents.
const MOTS_NOTES = {
  0: ['do', 'dos', 'dot', 'doh', 'deau', 'dau', 'ut', 'daux'],
  1: ['re', 'rai', 'raie', 'rez', 'ray', 'ret', 'reh', 'rais', 'raies', 'rhe', 'ree', 'rey'],
  2: ['mi', 'mie', 'mis', 'mit', 'my', 'mii', 'mies', 'mee'],
  3: ['fa', 'fat', 'fas', 'far', 'fard', 'fah', 'phare'],
  4: ['sol', 'sole', 'sold', 'solde', 'saule', 'sols', 'soles', 'solle'],
  5: ['la', 'las', 'lah', 'lat', 'lâ', 'laa'],
  6: ['si', 'scie', 'six', 'ci', 'sci', 'sil', 'sie', 'cie', 'sis', 'scies', 'see', 'sit']
};
const MOT_VERS_NOTE = {};
Object.keys(MOTS_NOTES).forEach(r => MOTS_NOTES[r].forEach(m => { MOT_VERS_NOTE[m] = Number(r); }));

// Indique si le navigateur sait reconnaître la voix.
function voixDisponible() { return !!(window.SpeechRecognition || window.webkitSpeechRecognition); }

// Extrait la liste des notes (rang + altération) d’une phrase entendue.
function notesDansTexte(texte) {
  const mots = texte.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '').split(/[^a-z]+/).filter(Boolean);
  const res = [];
  mots.forEach(m => {
    if (m in MOT_VERS_NOTE) res.push({ rang: MOT_VERS_NOTE[m], a: 0 });
    else if ((m === 'diese' || m === 'dieze') && res.length) res[res.length - 1].a = 1;
    else if ((m === 'bemol' || m === 'bemole') && res.length) res[res.length - 1].a = -1;
  });
  return res;
}

// Écoute continue : appelle surNote({rang, a}) pour chaque nom de note dit, sans doublon.
class EcouteVocale {
  constructor(surNote, surEtat) {
    this.surNote = surNote; this.surEtat = surEtat || (() => {});
    this.actif = false; this.emis = {}; this.reco = null; this.local = false;
  }

  // Démarre l’écoute ; demande la reconnaissance sur l’appareil si le navigateur la propose.
  async demarrer() {
    const R = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!R) throw new Error('La reconnaissance vocale n’est pas disponible ici. Essaie Chrome ou Edge, ou réponds avec les boutons.');
    this.actif = true;
    const reco = new R();
    reco.lang = 'fr-FR';
    reco.continuous = true;
    reco.interimResults = true;   // réagit dès le début du mot, sans attendre la fin de la phrase
    reco.maxAlternatives = 3;
    // Reconnaissance sur l’appareil (rien n’est envoyé) quand le navigateur le permet
    try {
      if (typeof R.available === 'function' && 'processLocally' in reco) {
        const dispo = await R.available({ langs: ['fr-FR'], processLocally: true });
        if (dispo === 'available') { reco.processLocally = true; this.local = true; }
      }
    } catch (e) { /* option non prise en charge : reconnaissance du navigateur */ }
    reco.onresult = (ev) => this.resultat(ev);
    reco.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') { this.actif = false; this.surEtat('refus'); }
      else if (ev.error === 'network') this.surEtat('reseau');
    };
    reco.onend = () => {
      // Le navigateur coupe l’écoute après un silence : on la relance aussitôt
      if (this.actif) setTimeout(() => { if (this.actif) { this.emis = {}; try { reco.start(); } catch (e) { /* déjà lancée */ } } }, 150);
      else this.surEtat('arret');
    };
    this.reco = reco;
    this.emis = {};
    reco.start();
    this.surEtat('ecoute');
  }

  // Traite les résultats : n’envoie que les noms de notes nouveaux (les résultats provisoires sont mis à jour en direct).
  resultat(ev) {
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const r = ev.results[i];
      let notes = notesDansTexte(r[0].transcript);
      // Si la meilleure proposition ne contient aucune note, on regarde les autres
      if (!notes.length) for (let k = 1; k < r.length; k++) { notes = notesDansTexte(r[k].transcript); if (notes.length) break; }
      const deja = this.emis[i] || 0;
      for (let k = deja; k < notes.length; k++) this.surNote(notes[k]);
      this.emis[i] = Math.max(deja, notes.length);
    }
  }

  // Arrête l’écoute.
  arreter() {
    this.actif = false;
    try { if (this.reco) this.reco.abort(); } catch (e) { /* déjà arrêtée */ }
    this.reco = null;
  }
}
