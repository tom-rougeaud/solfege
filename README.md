# Solfax – solfège et saxophone alto en s’amusant

![Logo Solfax](images/logo.png)

Appli web gratuite pour apprendre le solfège et le saxophone alto en s’amusant, façon jeu : parcours progressif, défis chronométrés, lecture à voix haute, morceaux, oreille et compositeur.

**Ouvrir l’appli :** https://tom-rougeaud.github.io/solfege/

**Version prof (tout débloqué, données séparées) :** https://tom-rougeaud.github.io/solfege/prof.html

## Ce que contient l’appli

- **Parcours** : 8 chapitres, 24 sous-chapitres, 34 leçons (portée, Si-La-Sol, Do et Ré aigus, main droite, rythmes, notes aiguës, dièses et bémols, oreille). Chaque leçon a un tuto avec un repère, et chaque chapitre se termine par un défi.
- **15 types d’exercices** : nommer, placer (toucher ou glisser), ligne ou interligne, aigu ou grave, durées, silences, taper un rythme, note mystère, altérations, suites à glisser, voix, saxophone (micro), dictée.
- **Défis chrono** (30, 60 ou 90 s) avec records.
- **Lecture à voix haute** : l’appli reconnaît les noms de notes dits à voix haute et ignore les autres mots. Mode « à mon rythme » ou « prompteur ».
- **Morceaux et lecteur audio** : lecture, pause, tempo, boucle, métronome, noms des notes, partition qui défile, mode « je joue avec mon sax ».
- **À l’oreille** : retrouver une mélodie phrase par phrase, avec les pavés de couleur ou au saxophone.
- **Compositeur** : notes de la croche à la ronde (pointées comprises), silences automatiques, accords, dièses, bémols, déplacement par appui long, mesures 2/4, 3/4 ou 4/4, annuler / refaire, sauvegarde, export et import.
- **Sax libre** : accordeur avec la note écrite pour sax alto.
- **Fiches mémo imprimables** (A4) : une par chapitre, plus « toutes les notes » et « durées et silences ».
- Mots clés et noms de notes en couleur, réponses dans un ordre aléatoire, erreurs reprises en fin de leçon, accords selon le genre (garçon, fille, autre), touches Entrée et Espace pour valider.
- Gamification : XP, série de jours, objectif du jour, étoiles, badges. Installable sur l’écran d’accueil, fonctionne hors ligne.

## Données et confidentialité

Tout reste sur l’appareil (stockage du navigateur). Aucun compte, aucun traceur. Le micro n’est utilisé que sur demande. La reconnaissance vocale passe par le navigateur (voir la page « Confidentialité » de l’appli).

## Crédits et licences

- Conception : Tom Rougeaud, avec l’aide de l’IA Claude Opus 5.5 (Anthropic).
- Code et contenus : licence [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/deed.fr).
- Saxophone : vrais enregistrements du pack [« Sax Alto single notes »](https://freesound.org/people/MTG/packs/20239/) de **MTG** (Freesound), licence [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) ; recadrés, volume harmonisé, justesse corrigée.
- Piano et guitare : banque **FluidR3_GM** (Frank Wen), licence CC BY 3.0, via [gleitz/midi-js-soundfonts](https://github.com/gleitz/midi-js-soundfonts) ; recodés en mono.
- Polices : **Chewy** (Apache 2.0), **Nunito** (SIL OFL 1.1), police musicale « SolfegeMusique », sous-ensemble renommé de **Bravura** (Steinberg, SIL OFL 1.1).
- Morceaux : mélodies traditionnelles ou du domaine public, simplifiées.

## Ajouter un morceau

Les morceaux sont dans le bloc JSON `contenu` de `index.html`. Notation : `nom+octave/durée`, par exemple `sol4/n` (sol, noire). Durées : `c` croche, `n` noire, `np` noire pointée, `b` blanche, `bp` blanche pointée, `r` ronde ; `s` = silence ; `#` dièse, `b` bémol (`sib4/n`).
