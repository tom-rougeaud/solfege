/*
 * Projet : Solfège Sax  ·  Version : 2.0.0  ·  Date : 17/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.5 (Anthropic)
 *
 * Module : lecteur audio de partition (lecture, pause, tempo, boucle, métronome, curseur).
 * Les notes sont programmées un peu à l’avance sur l’horloge audio : le rythme reste précis
 * même si l’écran ralentit.
 */

/* ===== SECTION : Réglages du lecteur ===== */

const LECTEUR_AVANCE = 0.15;   // secondes programmées à l’avance
const LECTEUR_TIC = 25;        // ms entre deux programmations

/* ===== SECTION : Classe Lecteur ===== */

class Lecteur {
  // opts : partition() → {temps, evenements, fin}, tempo() → nombre, surPosition(croche), surEvenement(i), surEtat(enLecture), surFin()
  constructor(opts) {
    this.opts = opts;
    this.enLecture = false;
    this.pos = 0;              // position en croches quand le lecteur est arrêté
    this.boucle = false;
    this.metronome = false;
    this.poignees = [];
    this.minuterie = null;
    this.animation = null;
    this.dernierIndex = -1;
  }

  // Secondes par croche au tempo actuel.
  secParCroche() { return 30 / this.opts.tempo(); }

  // Position actuelle (en croches), y compris pendant la lecture.
  position() {
    if (!this.enLecture) return this.pos;
    return this.posRef + (ctxAudio.currentTime - this.tRef) / this.secParCroche();
  }

  // Lance la lecture depuis la position actuelle (charge l’instrument si besoin).
  async jouer() {
    if (this.enLecture) return;
    if (!assurerAudio()) { toast('Le son n’est pas disponible sur cet appareil.', 'erreur'); return; }
    await chargerInstrument(reglages.instrument);
    const part = this.opts.partition();
    if (!part.evenements.length) { toast('Il n’y a pas encore de notes à jouer.'); return; }
    if (this.pos >= part.fin) this.pos = 0;
    this.part = part;
    this.enLecture = true;
    this.posRef = this.pos;
    this.tRef = ctxAudio.currentTime + 0.08;
    this.index = part.evenements.findIndex(e => e.debut >= this.pos - 1e-6);
    if (this.index < 0) this.index = part.evenements.length;
    this.prochainTemps = Math.ceil(this.pos / 2 - 1e-6);
    this.minuterie = setInterval(() => this.programmer(), LECTEUR_TIC);
    this.programmer();
    this.animer();
    if (this.opts.surEtat) this.opts.surEtat(true);
  }

  // Instant (horloge audio) d’une position en croches.
  instant(pos) { return this.tRef + (pos - this.posRef) * this.secParCroche(); }

  // Programme les notes et les clics qui tombent dans la fenêtre à venir.
  programmer() {
    const part = this.part, horizon = ctxAudio.currentTime + LECTEUR_AVANCE, spc = this.secParCroche();
    while (this.index < part.evenements.length && this.instant(part.evenements[this.index].debut) < horizon) {
      const e = part.evenements[this.index];
      const t = this.instant(e.debut);
      e.notes.forEach(n => this.poignees.push(jouerNote(midiDuPas(n.p, n.a), e.d * spc * 0.94, t)));
      this.index++;
    }
    while (this.instant(this.prochainTemps * 2) < horizon && this.prochainTemps * 2 < part.fin) {
      if (this.metronome) clic(this.instant(this.prochainTemps * 2), this.prochainTemps % (part.temps) === 0);
      this.prochainTemps++;
    }
    // Garde seulement les poignées récentes (mémoire)
    if (this.poignees.length > 64) this.poignees.splice(0, this.poignees.length - 64);
    if (this.index >= part.evenements.length && ctxAudio.currentTime >= this.instant(part.fin)) {
      if (this.boucle) {
        this.posRef = 0; this.tRef = this.instant(part.fin); this.index = 0; this.prochainTemps = 0;
      } else {
        this.arreter(true);
        if (this.opts.surFin) this.opts.surFin();
      }
    }
  }

  // Met à jour le curseur et l’événement en cours à chaque image.
  animer() {
    const etape = () => {
      if (!this.enLecture) return;
      const p = this.position();
      if (this.opts.surPosition) this.opts.surPosition(Math.max(0, p));
      const evs = this.part.evenements;
      let i = -1;
      for (let k = 0; k < evs.length; k++) { if (evs[k].debut <= p + 1e-6) i = k; else break; }
      if (i !== this.dernierIndex) { this.dernierIndex = i; if (this.opts.surEvenement) this.opts.surEvenement(i); }
      this.animation = requestAnimationFrame(etape);
    };
    this.animation = requestAnimationFrame(etape);
  }

  // Met en pause (garde la position) ; « fin » : on revient au début.
  arreter(fin) {
    if (!this.enLecture) return;
    this.pos = fin ? 0 : this.position();
    this.enLecture = false;
    clearInterval(this.minuterie);
    cancelAnimationFrame(this.animation);
    this.poignees.forEach(h => h.arreter());
    this.poignees = [];
    this.dernierIndex = -1;
    if (this.opts.surEtat) this.opts.surEtat(false);
    if (this.opts.surPosition) this.opts.surPosition(this.pos);
  }

  // Revient au début.
  rembobiner() {
    const jouait = this.enLecture;
    this.arreter(true);
    this.pos = 0;
    if (this.opts.surPosition) this.opts.surPosition(0);
    if (this.opts.surEvenement) this.opts.surEvenement(-1);
    if (jouait) this.jouer();
  }

  // Va à une position (en croches).
  allerA(pos) {
    const jouait = this.enLecture;
    if (jouait) this.arreter();
    this.pos = Math.max(0, pos);
    if (this.opts.surPosition) this.opts.surPosition(this.pos);
    if (jouait) this.jouer();
  }

  // Le tempo a changé : on garde la position actuelle comme nouveau repère.
  tempoChange() {
    if (!this.enLecture) return;
    const p = this.position();
    this.posRef = p; this.tRef = ctxAudio.currentTime;
  }

  // Bascule lecture / pause.
  basculer() { if (this.enLecture) this.arreter(); else this.jouer(); }
}
