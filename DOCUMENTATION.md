# U-MEAL PRO – Phase 1 : le socle (version 1.0.0)

Application web installable (PWA), autonome, sans service payant, sans IA payante. Elle est indépendante d'AP2MD CONNECT PRO.
Les données sont enregistrées **sur l'appareil** (IndexedDB) et l'application fonctionne **hors connexion** après la première ouverture.

## 1. Contenu du dossier

```
app/                 <- l'application (c'est ce dossier que l'on publie)
  index.html, manifest.webmanifest, sw.js
  css/style.css
  js/seed.js         données par défaut (profils, secteurs, modules, listes)
  js/core.js         noyau : base locale, connexion, droits, journal, sauvegardes
  js/ui.js           composants d'interface
  js/pages.js        pages de la phase 1
  js/app.js          démarrage et navigation
  icons/             icônes d'installation
tests/test_phase1.py 55 tests automatiques (navigateur réel)
DOCUMENTATION.md     ce fichier
```

## 2. Mettre l'application en ligne gratuitement (GitHub Pages)

1. Créez un dépôt GitHub (public, pour le plan gratuit), par exemple `u-meal-pro`.
2. Envoyez-y **le contenu du dossier `app/`** (index.html à la racine du dépôt).
3. Dépôt > Settings > Pages > Source : « Deploy from a branch », branche `main`, dossier `/ (root)`.
4. Ouvrez l'adresse fournie (https://VOTRE-COMPTE.github.io/u-meal-pro/). L'HTTPS est obligatoire pour l'installation et le hors connexion.
5. Android (Chrome) : menu ⋮ > « Installer l'application ». Windows (Chrome/Edge) : icône d'installation dans la barre d'adresse.

Test rapide sans Internet : dans le dossier `app/`, lancez `python3 -m http.server 8000` puis ouvrez http://localhost:8000.

**Important** : le dépôt est public, mais ne contient **aucune donnée** : les données restent sur chaque appareil.

## 3. Première utilisation

1. Premier écran : créez le compte du **super administrateur** (mot de passe : 8 caractères minimum, lettres et chiffres).
2. Menu **Organisations** > « Nouvelle organisation » : l'organisation reçoit automatiquement 23 secteurs, 24 modules et des listes de référence modifiables.
3. Menu **Utilisateurs** : créez les comptes (10 profils). Le mot de passe provisoire doit être changé à la première connexion.
4. Menu **Droits d'accès** : réglez, pour chaque profil, Aucun / Lecture / Écriture par famille de modules.
5. Menu **Sauvegardes** : exportez régulièrement un fichier de sauvegarde (chiffrable par phrase secrète).

## 4. Fonctions livrées (modules 1, 2, 3 et socle)

| Fonction | Détail |
|---|---|
| Organisations | Nom officiel, sigle, adresse, pays, domaine, coordonnées, logo, responsable, partenaires, informations administratives. Codes automatiques ORG-0001… Archivage/restauration. |
| Séparation des organisations | Chaque lecture et chaque écriture est filtrée par organisation dans le noyau (pas seulement à l'écran). |
| Utilisateurs | 10 profils, activation/désactivation, réinitialisation du mot de passe, blocage 1 minute après 5 échecs, déconnexion après 30 min d'inactivité. |
| Droits | Matrice profil × famille de modules (Aucun/Lecture/Écriture), valeurs par défaut rétablissables. |
| Configuration universelle | Secteurs (ajout libre), 7 listes de référence (types de projets, catégories de bénéficiaires, unités, critères de désagrégation, types d'activités, types de documents, types de rapports), champs personnalisés par formulaire et par secteur avec aperçu du formulaire, activation des modules par organisation. |
| Sauvegardes | Export (toutes les organisations ou une seule), chiffrement AES-256 facultatif, somme de contrôle, import « fusionner » (conflits signalés, version locale conservée) ou « restaurer » (confirmation à taper), points de restauration automatiques avant les opérations importantes. |
| Journal | Qui a fait quoi et quand, avec les valeurs avant/après ; export CSV. |
| Hors connexion | Service worker : l'application se recharge sans réseau. |
| Aucune suppression | Aucune fonction de suppression des données métier : archivage et restauration uniquement. |

## 5. Limites à connaître (honnêtes)

- **Sécurité en mode local** : les droits sont appliqués par l'application, les mots de passe sont hachés (PBKDF2), mais une personne qui contrôle l'appareil et ses outils de développement peut lire la base locale. Ce n'est pas la sécurité d'un serveur.
- **Pas de partage en direct** : plusieurs personnes ne voient pas les mêmes données en temps réel. Le partage se fait par fichiers de sauvegarde (fusion) en attendant la synchronisation distante facultative prévue plus tard.
- **Données du navigateur** : vider les données du site efface la base locale. Seules les sauvegardes permettent de tout retrouver.
- **Mot de passe du dernier super administrateur perdu** : récupération uniquement en rechargeant une sauvegarde sur une installation neuve.
- Testé sur Chromium (ordinateur, mode téléphone simulé). **Non testé sur un téléphone Android réel** : à vérifier à l'installation (installation sur l'écran d'accueil, fonctionnement hors connexion).
- Les modules 4 à 24 (projets, bénéficiaires, imports Kobo, finances, rapports…) sont listés mais **pas encore développés** (phases 3 à 9).

## 6. Tests

`python3 tests/test_phase1.py` (nécessite Playwright et Chromium) : 55 vérifications — création du compte, mots de passe, séparation des organisations, droits, champs différents pour Pêche / WASH / Santé, archivage, journal, sauvegardes (chiffrement, altération, fusion, restauration, annulation), blocage après échecs, protection contre l'injection de code dans les noms, affichage mobile, hors connexion.

## 7. Prochaine étape (Phase 3)

Projets et programmes, activités, indicateurs, cadre logique, avec calcul automatique des taux d'atteinte, en réutilisant la configuration (secteurs, champs personnalisés, listes) de cette phase.
