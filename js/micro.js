/*
 * Projet : Solfax  ·  Version : 2.1.0  ·  Date : 17/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.5 (Anthropic)
 *
 * Module : micro.
 * 1) Détection de la note jouée au saxophone (ou chantée), algorithme YIN, analysée sur l’appareil, sans enregistrement.
 *    Porte de bruit adaptative : le bruit de la pièce est mesuré au démarrage ; un son bref ou non musical est ignoré.
 * 2) Reconnaissance des noms de notes dits à voix haute (API vocale du navigateur), en continu et relancée
 *    automatiquement ; seuls les noms de notes sont retenus, les autres mots et bruits sont ignorés.
 */

/* ===== SECTION : Détection de hauteur ===== */

// Fréquences cherchées : de 65 Hz (voix grave) à 1500 Hz (aigus du sax)
const FREQ_MIN = 65, FREQ_MAX = 1500;
// Seuil de YIN : plus petit = son plus « net » exigé (le bruit n’est pas net)
const SEUIL_YIN = 0.14;
// Nombre d’analyses identiques d’affilée pour valider une note (≈ 0,17 s)
const IMAGES_STABLES = 5;
// Durée de mesure du bruit de la pièce au démarrage (ms)
const CALIBRAGE_MS = 700;

const micro = { flux: null, analyseur: null, tampon: null, actif: false, rappel: null, derniere: null, compte: 0, image: 0, fond: 0, debut: 0, mesures: [], silenceDepuis: 0 };

// Estime la fréquence fondamentale d’un tampon audio (YIN) ; renvoie {f, nettete} ou null si le son n’est pas net.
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
  if (tau < 1) return null;
  // Interpolation parabolique pour une fréquence plus précise
  const a = dn[tau - 1] || dn[tau], b = dn[tau], c = dn[tau + 1] || dn[tau];
  const decal = (a + c - 2 * b) ? (a - c) / (2 * (a + c - 2 * b)) : 0;
  return { f: sr / (tau + decal), nettete: 1 - b };
}

// Allume le micro et appelle rappel(info) à chaque analyse.
// info : {volume, seuil, midiEcrit (arrondi), continu (décimal), cents, stable, etat}
async function demarrerMicro(rappel) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Le micro n’est pas disponible dans ce navigateur.');
  const c = assurerAudio();
  if (!c) throw new Error('Audio indisponible.');
  arreterMicro();
  // Pas de réduction de bruit : elle abîme les sons tenus des instruments
  micro.flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  try { await c.resume(); } catch (e) { /* déjà actif */ }
  const source = c.createMediaStreamSource(micro.flux);
  micro.analyseur = c.createAnalyser();
  micro.analyseur.fftSize = 2048;
  source.connect(micro.analyseur);
  // Branche muette vers la sortie : certains navigateurs (Safari) n’analysent rien sans elle
  const muet = c.createGain(); muet.gain.value = 0;
  micro.analyseur.connect(muet); muet.connect(c.destination);
  micro.tampon = new Float32Array(micro.analyseur.fftSize);
  micro.actif = true; micro.rappel = rappel; micro.derniere = null; micro.compte = 0;
  micro.debut = performance.now(); micro.mesures = []; micro.fond = 0; micro.silenceDepuis = performance.now();
  boucleMicro();
}

// Seuil de volume : le plus grand entre le réglage de sensibilité et 2,5 × le bruit de la pièce.
function seuilMicro() { return Math.max(reglages.sensibilite, micro.fond * 2.5); }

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
  const maintenant = performance.now();
  // Calibrage : on écoute le bruit de la pièce pendant quelques instants
  if (maintenant - micro.debut < CALIBRAGE_MS) {
    micro.mesures.push(rms);
    if (micro.rappel) micro.rappel({ volume: rms, seuil: reglages.sensibilite, midiEcrit: null, continu: null, cents: 0, stable: false, etat: 'calibrage' });
    micro.image = requestAnimationFrame(boucleMicro);
    return;
  }
  if (micro.mesures.length) {
    const tri = micro.mesures.slice().sort((a, b) => a - b);
    micro.fond = Math.min(0.03, tri[Math.floor(tri.length / 2)]);
    micro.mesures = [];
  }
  const seuil = seuilMicro();
  let info = { volume: rms, seuil: seuil, midiEcrit: null, continu: null, cents: 0, stable: false, etat: 'silence' };
  if (rms >= seuil) {
    micro.silenceDepuis = maintenant;
    const r = detecterFrequence(micro.tampon, ctxAudio.sampleRate);
    if (r) {
      const midiReel = 69 + 12 * Math.log2(r.f / 440);
      const continu = reglages.transposer ? midiReel + DECALAGE_ALTO : midiReel;
      const arrondi = Math.round(continu);
      micro.compte = (micro.derniere === arrondi) ? micro.compte + 1 : 1;
      micro.derniere = arrondi;
      info = { volume: rms, seuil: seuil, midiEcrit: arrondi, continu: continu, cents: Math.round((continu - arrondi) * 100), stable: micro.compte >= IMAGES_STABLES, etat: 'note' };
    } else { micro.compte = 0; micro.derniere = null; info.etat = 'bruit'; }
  } else {
    micro.compte = 0; micro.derniere = null;
    if (maintenant - micro.silenceDepuis > 4000) info.etat = 'rien';
  }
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
  5: ['la', 'las', 'lah', 'lat', 'laa'],
  6: ['si', 'scie', 'six', 'ci', 'sci', 'sil', 'sie', 'cie', 'sis', 'scies', 'see', 'sit']
};
const MOT_VERS_NOTE = {};
Object.keys(MOTS_NOTES).forEach(r => MOTS_NOTES[r].forEach(m => { MOT_VERS_NOTE[m] = Number(r); }));
// Confiance minimale d’un résultat final (quand le navigateur la donne) : filtre les bruits mal compris
const CONFIANCE_MIN = 0.3;
// Sans aucune activité pendant ce temps, l’écoute est relancée (ms)
const VEILLE_MAX = 8000;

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
// surEtat reçoit : ecoute, parle, relance, refus, reseau, micro, arret.
class EcouteVocale {
  constructor(surNote, surEtat) {
    this.surNote = surNote; this.surEtat = surEtat || (() => {});
    this.actif = false; this.emis = {}; this.provisoire = {}; this.reco = null; this.local = false; this.activite = 0; this.veille = null;
  }

  // Démarre l’écoute ; demande la reconnaissance sur l’appareil si le navigateur la propose.
  async demarrer() {
    const R = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!R) throw new Error('La reconnaissance vocale n’est pas disponible ici. Essaie Chrome ou Edge, ou réponds avec les boutons.');
    this.actif = true;
    this.R = R;
    // Reconnaissance sur l’appareil (rien n’est envoyé) quand le navigateur le permet
    try {
      if (typeof R.available === 'function') {
        const dispo = await R.available({ langs: ['fr-FR'], processLocally: true });
        this.local = dispo === 'available';
      }
    } catch (e) { this.local = false; }
    this.lancer();
    // Veille : si le navigateur s’est endormi sans prévenir, on relance l’écoute
    this.veille = setInterval(() => { if (this.actif && Date.now() - this.activite > VEILLE_MAX) this.relancer(); }, 2000);
  }

  // Crée et démarre un nouvel objet de reconnaissance (plus fiable que de réutiliser l’ancien).
  lancer() {
    if (!this.actif) return;
    const reco = new this.R();
    reco.lang = 'fr-FR';
    reco.continuous = true;
    reco.interimResults = true;
    reco.maxAlternatives = 3;
    if (this.local && 'processLocally' in reco) reco.processLocally = true;
    reco.onstart = () => { this.activite = Date.now(); this.surEtat('ecoute'); };
    reco.onspeechstart = () => { this.activite = Date.now(); this.surEtat('parle'); };
    reco.onresult = (ev) => { this.activite = Date.now(); this.resultat(ev); };
    reco.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') { this.actif = false; this.surEtat('refus'); }
      else if (ev.error === 'network') this.surEtat('reseau');
      else if (ev.error === 'audio-capture') this.surEtat('micro');
    };
    reco.onend = () => {
      if (this.reco !== reco) return;
      // Le navigateur coupe l’écoute après un silence : on la relance aussitôt
      if (this.actif) { this.surEtat('relance'); setTimeout(() => this.lancer(), 200); } else this.surEtat('arret');
    };
    this.reco = reco;
    this.emis = {}; this.provisoire = {};
    this.activite = Date.now();
    try { reco.start(); } catch (e) { setTimeout(() => this.relancer(), 500); }
  }

  // Arrête l’objet en cours et en relance un neuf.
  relancer() {
    const ancien = this.reco;
    this.reco = null;
    try { if (ancien) ancien.abort(); } catch (e) { /* déjà arrêté */ }
    setTimeout(() => this.lancer(), 250);
  }

  // Traite les résultats. Un résultat provisoire n’est accepté que s’il reste identique deux fois de suite
  // (un bruit change sans arrêt) ; un résultat final peu sûr est ignoré.
  resultat(ev) {
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const r = ev.results[i];
      if (r.isFinal && r[0].confidence > 0 && r[0].confidence < CONFIANCE_MIN) continue;
      let notes = notesDansTexte(r[0].transcript);
      if (!notes.length) for (let k = 1; k < r.length; k++) { notes = notesDansTexte(r[k].transcript); if (notes.length) break; }
      const cle = JSON.stringify(notes);
      let acceptees = notes.length;
      if (!r.isFinal) {
        const stable = this.provisoire[i] === cle;
        this.provisoire[i] = cle;
        if (!stable) acceptees = Math.max(0, notes.length - 1);   // le dernier mot peut encore changer
      }
      const deja = this.emis[i] || 0;
      for (let k = deja; k < acceptees; k++) this.surNote(notes[k]);
      this.emis[i] = Math.max(deja, acceptees);
    }
  }

  // Arrête l’écoute.
  arreter() {
    this.actif = false;
    clearInterval(this.veille);
    const r = this.reco; this.reco = null;
    try { if (r) r.abort(); } catch (e) { /* déjà arrêtée */ }
  }
}
