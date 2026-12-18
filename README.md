# Loto Affichage (prototype 0.1)

Affichage automatique des numéros de loto sur le grand écran (vidéoprojecteur), à partir de ce que dit l'animateur.
Cette première version fonctionne **sans audio** : les annonces se saisissent dans « Simuler une annonce ».
La reconnaissance vocale locale (Vosk) est l'étape suivante et alimentera la même file (`window.lotoHandleSegment(texte)`).

## Utilisation
1. Brancher le vidéoprojecteur, Windows en mode « Étendre » (Win + P).
2. Lancer l'appli : le grand écran s'ouvre en plein écran sur le projecteur (sinon bouton « Ouvrir »).
3. Écran opérateur (portable) : l'annonce détectée apparaît avec un niveau de confiance.
   - **Entrée** : afficher · **Échap** : ignorer · **Ctrl+Z** : annuler le dernier numéro.
   - Une annonce « Douteuse » ne part jamais avec Entrée : il faut cliquer explicitement.
   - Saisie manuelle : taper le numéro puis Entrée.
4. Nom du club, logo, lot en jeu et plage (1-90 ou 1-75) se règlent à droite. L'état est sauvegardé (reprise après plantage).

## Styles d'annonce gérés
- Nombre seul : « quarante-sept », « quatre-vingt-dix », « soixante et onze »
- Chiffre par chiffre + nombre : « quatre, sept : quarante-sept » (les deux doivent concorder, sinon alerte)
- Chiffres seuls : « quatre sept » (confiance moyenne)
- Expressions : « les deux petits canards » = 22 (dictionnaire modifiable via le bouton « Dictionnaire d'expressions… »)

## Développement
```
npm install
npm start          # lancer
npm test           # tests de l'analyseur
npm run dist       # installateur Windows (NSIS) dans dist/
```

## À faire (étape suivante)
- Capture micro + Vosk (grammaire fermée, modèle français embarqué), découpage par silences
- Choix du périphérique audio (micro USB près de l'animateur ou entrée ligne de la table de mixage)
- Vérifier/compléter le dictionnaire d'expressions avec les habitudes de vos animateurs
