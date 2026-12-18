# Loto Affichage (0.5)

Affichage automatique des numéros de loto sur le grand écran (vidéoprojecteur), à partir de ce que dit l'animateur.
Les annonces arrivent soit du **micro** (reconnaissance vocale locale Vosk, 100 % hors ligne), soit de « Simuler une annonce » (saisie de texte pour tester). Les deux passent par la même file de validation.

## Utilisation
1. Brancher le vidéoprojecteur, Windows en mode « Étendre » (Win + P).
2. Lancer l'appli : le grand écran s'ouvre en plein écran sur le projecteur (sinon bouton « Ouvrir »).
3. Écran opérateur (portable) : l'annonce détectée apparaît avec un niveau de confiance.
   - **Entrée** : afficher · **Échap** : ignorer · **Ctrl+Z** : annuler le dernier numéro.
   - Une annonce « Douteuse » ne part jamais avec Entrée : il faut cliquer explicitement.
   - Saisie manuelle : taper le numéro puis Entrée.
4. Nom du club, logo, lot en jeu et plage (1-90 ou 1-75) se règlent à droite. L'état est sauvegardé (reprise après plantage).

## Grand écran
Dernier numéro en très gros, les 5 précédents, **tableau 1 à 90** (ou 1 à 75) où les numéros sortis s'allument (le dernier en blanc), logo, nom du club et lot en jeu. Le tableau se masque avec la case « Afficher le tableau des numéros sortis » (alors 8 numéros d'historique sont affichés).

## Rapidité
L'animateur donne le rythme, pas l'appli. Un numéro fiable (« quarante-sept », « quatre sept quarante sept ») est pris **dès qu'il est stable dans la phrase en cours**, environ 0,3 s après la dernière syllabe, sans attendre la fin de phrase. Un nombre qui peut encore s'allonger (« quarante », « quatre-vingt ») attend 0,9 s au cas où la suite arrive. Les phrases coupées par de petites pauses sont regroupées en 0,8 s, et un numéro déjà pris n'est jamais ajouté deux fois (anti-écho). En mode automatique le délai par défaut est « tout de suite ».

## Mode d'affichage
- **Validation manuelle** (par défaut) : chaque annonce attend Entrée.
- **Automatique pour les annonces fiables** : une annonce « Fiable » (et pas déjà sortie) part seule après un délai réglable (tout de suite, 1, 2 ou 3 s). Échap annule pendant le délai, Ctrl+Z après. Les annonces douteuses, moyennes ou en doublon restent toujours à valider.

## Styles d'annonce gérés
- Nombre seul : « quarante-sept », « quatre-vingt-dix », « soixante et onze »
- Chiffre par chiffre + nombre : « quatre, sept : quarante-sept » (les deux doivent concorder, sinon alerte)
- Chiffres seuls : « quatre sept » (confiance moyenne)
- Expressions : « les deux petits canards » = 22 (dictionnaire modifiable via le bouton « Dictionnaire d'expressions… »)

## Écoute micro
1. `npm run model` télécharge le petit modèle français Vosk (~40 Mo) dans `models/` (une seule fois, internet nécessaire à ce moment-là). Un modèle plus précis peut être installé avec `npm run model -- --url <url du zip>`.
2. Dans l'appli : choisir l'entrée audio (micro USB près de l'animateur, ou carte son USB branchée sur la table de mixage), puis « Démarrer l'écoute ».
3. Modes : **vocabulaire fermé** (recommandé : le moteur ne connaît que les nombres, les expressions du dictionnaire et quelques mots courants) ou **reconnaissance libre**.
4. Les phrases finales reconnues à moins de 1,5 s d'intervalle sont regroupées (« quatre sept » puis « quarante sept »), puis analysées et placées dans la file de validation.

## Développement
```
npm install        # télécharge aussi la bibliothèque Vosk de la plateforme (GitHub)
npm run model      # modèle vocal français
npm start          # lancer
npm test           # tests (analyseur, moteur vocal simulé, regroupement)
npm run dist       # installateur Windows (NSIS) dans dist/ (à lancer sous Windows)
```
Variable `LOTO_FAKE_STT=1` : faux moteur vocal pour tester la chaîne micro → file sans modèle.

## Fabriquer l'installateur Windows (à faire sur un PC Windows)
1. Installer Node.js (version LTS) et Git.
2. `git clone https://github.com/cavarec/loto.git`, puis `cd loto`
3. `npm install` (télécharge aussi la bibliothèque Vosk pour Windows)
4. `npm run model` (le modèle vocal est ensuite inclus dans l'installateur)
5. `npm run dist` : l'installateur `Loto Affichage Setup 0.5.0.exe` apparaît dans le dossier `dist/`.
   Variante sans installateur : `npm run pack` produit le dossier `dist/win-unpacked/` (lancer `Loto Affichage.exe`, copiable sur une clé USB).

## Pas encore vérifié
- Précision réelle de la reconnaissance sur de vraies annonces (le modèle n'était pas téléchargeable pendant le développement). À régler sur un enregistrement : formes des mots dans le lexique du modèle (ex. « quatre-vingt-dix »), délai de coupure entre deux phrases, mode fermé ou libre.
- Installateur Windows et plein écran sur un vrai vidéoprojecteur.
- Performance sur le portable (le petit modèle est prévu pour des machines modestes).
