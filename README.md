# EAN Bulk Add — Asten Retail (RPOS)

Automatisation de l'ajout en masse d'articles via leur code EAN sur la page **Print Labels** d'Asten Retail (RPOS). Compatible Windows, macOS et Linux.

Le script lit un fichier `.txt` contenant une liste de codes EAN (un par ligne), se connecte à ton compte Asten, ajoute chaque article un par un dans la sélection d'étiquettes, et génère un rapport CSV + résumé Markdown détaillant ce qui a marché et ce qui a échoué.

---

## Table des matières

1. [Installation rapide (recommandée)](#installation-rapide-recommandée)
2. [Installation manuelle par système](#installation-manuelle-par-système)
3. [Version portable (PC sans droits admin)](#version-portable-pc-sans-droits-admin)
4. [Usage quotidien (tout-en-un)](#usage-quotidien-tout-en-un)
5. [Format du fichier EAN](#format-du-fichier-ean)
6. [Configuration `.env`](#configuration-env)
7. [Pendant le run](#pendant-le-run)
8. [Sortie et rapport](#sortie-et-rapport)
9. [Reprise après interruption](#reprise-après-interruption)
10. [Re-capturer la session manuellement](#re-capturer-la-session-manuellement)
11. [Dépannage](#dépannage)

---

## Installation rapide (recommandée)

Le script d'installation détecte ton OS et installe automatiquement Node.js, pnpm, les dépendances et Chromium.

### Windows

Double-clique simplement sur **`install.bat`** dans l'explorateur Windows.

> Le script utilise `winget` (built-in sur Windows 10/11) pour installer Node.js. Si winget n'est pas dispo, il te guide vers [nodejs.org](https://nodejs.org/).

> ⚠️ Si Node.js vient d'être installé pour la première fois, **ferme et rouvre le terminal**, puis relance `install.bat`. Le PATH a besoin d'être rechargé.

### macOS / Linux

Ouvre un terminal dans le dossier du projet et lance :

```bash
bash install.sh
```

> Sur macOS, le script utilise [Homebrew](https://brew.sh/) pour installer Node. Si tu n'as pas brew, le script te guidera pour l'installer en une commande.
>
> Sur Linux, le script détecte ton package manager (apt / dnf / yum / pacman / zypper) et installe Node via la méthode appropriée.

À la fin de l'installation, tu verras :
```
=================================================
  Installation terminée avec succès !
=================================================

Prochaine étape : capturer ta session Asten Retail

  pnpm auth
```

Passe à la section **[Première utilisation](#première-utilisation)**.

---

## Installation manuelle par système

À utiliser uniquement si l'installer auto n'a pas marché.

### Windows (manuel)

1. Télécharge et installe **Node.js LTS** depuis https://nodejs.org/ (le `.msi` recommandé, version "LTS")
2. Ouvre PowerShell ou cmd dans le dossier du projet
3. Lance ces commandes :
   ```
   corepack enable
   pnpm install
   copy .env.example .env
   ```

### macOS (manuel)

1. Si Homebrew n'est pas installé :
   ```bash
   /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
   ```
2. Installe Node.js :
   ```bash
   brew install node
   ```
3. Dans le dossier du projet :
   ```bash
   corepack enable
   pnpm install
   cp .env.example .env
   ```

### Linux Ubuntu / Debian (manuel)

```bash
curl -fsSL https://deb.nodesource.com/setup_lts.x | sudo -E bash -
sudo apt-get install -y nodejs
corepack enable
pnpm install
cp .env.example .env
```

### Linux Fedora / RHEL / CentOS (manuel)

```bash
sudo dnf install -y nodejs npm
corepack enable
pnpm install
cp .env.example .env
```

### Linux Arch (manuel)

```bash
sudo pacman -S nodejs npm
corepack enable
pnpm install
cp .env.example .env
```

### Versions minimales requises

- **Node.js** : 20.x LTS ou plus récent
- **pnpm** : 9.x ou plus récent (auto via corepack)
- **Espace disque** : ~250 Mo (Chromium ~180 Mo + dépendances)

---

## Version portable (PC sans droits admin)

Si le PC cible **n'a pas Node.js** et **ne peut pas l'installer** (pas de droits admin, internet restreint, AppLocker permissif sur les `.exe`...), on a une **version portable Windows totalement autonome**.

### Caractéristiques

- **Aucun install requis** — extraire le ZIP suffit
- **Aucun droit admin requis** — tourne dans le profil utilisateur
- **Aucun téléchargement au runtime** — tout est dans le ZIP
- **Pas de Chromium bundled** — utilise **Microsoft Edge** (préinstallé sur Windows 10/11) via `channel: 'msedge'` de Playwright
- **Taille** : ZIP ~50 MB, extrait ~160 MB

### Construire le bundle (une fois, sur ton PC dev)

```powershell
powershell -ExecutionPolicy Bypass -File .\build-portable.ps1
```

Le script :
1. Télécharge Node.js v22 portable depuis nodejs.org (~30 MB)
2. Installe les dépendances en mode `--ignore-scripts` (skip Chromium)
3. Génère un `start.bat` portable qui pointe vers le Node local
4. Génère un `.env` configuré avec `PLAYWRIGHT_CHANNEL=msedge`
5. Zippe le tout dans `ean-bulk-add-portable.zip`

### Déployer sur le PC restreint

1. Copie `ean-bulk-add-portable.zip` via USB / partage réseau / Dropbox / mail
2. Sur le PC cible : extrait le ZIP n'importe où (Bureau, Documents...)
3. Édite le `.env` extrait : remplace `YOUR_TENANT` par ton identifiant Asten
4. Drag & drop ton fichier `.txt` sur `start.bat` extrait

Au tout premier lancement, une fenêtre **Edge** s'ouvre pour te connecter à Asten. Aucune installation requise.

### Pré-requis du PC cible

- Windows 10 ou 11
- Microsoft Edge OU Google Chrome (au moins un des deux, généralement Edge est par défaut)
- 250 MB d'espace disque libre
- **Aucune connexion internet nécessaire** une fois le ZIP copié

### Si Edge n'est pas dispo (rare)

Édite le `.env` du bundle extrait et change :
```
PLAYWRIGHT_CHANNEL=chrome
```
pour utiliser Google Chrome à la place.

---

## Usage quotidien (tout-en-un)

**Un seul point d'entrée pour tout** : `start.bat` (Windows) ou `start.sh` (Mac/Linux).

Le lanceur détecte automatiquement si tu es déjà connecté à Asten :
- **Si oui** → ton fichier d'EAN est traité directement
- **Si non** → une fenêtre Chromium s'ouvre, tu te connectes, retour terminal + Entrée, et le traitement démarre

Donc pour quelqu'un qui découvre l'app : **double-clic sur `start.bat` et c'est tout**. Au pire, il fait son login une fois, plus jamais après.

### Méthode 1 — Drag & drop (Windows, le plus rapide)

Glisse ton fichier `.txt` (1 EAN par ligne) directement sur **`start.bat`** dans l'explorateur. Voilà.

### Méthode 2 — Double-clic (Windows)

Double-clique sur `start.bat`. Une boîte de dialogue s'ouvre pour choisir le fichier.

### Méthode 3 — Lanceur shell (macOS / Linux)

```bash
bash start.sh                       # ouvre un dialogue (Mac: AppleScript, Linux: zenity)
bash start.sh /chemin/vers/eans.txt # passage direct du fichier
```

Tu peux aussi rendre `start.sh` exécutable :
```bash
chmod +x start.sh
./start.sh
```

### Méthode 4 — Ligne de commande directe (toutes plateformes)

Pour bypass le wrapper et lancer directement (sans la vérification auth.json) :
```bash
pnpm start chemin/vers/eans.txt
pnpm start                        # utilise eans/input.txt par défaut
```

> 🔒 **Sécurité de la session** : la session capturée est stockée dans `auth.json` (gitignored). Elle contient tes cookies, **ne la partage avec personne** — c'est l'équivalent d'un mot de passe temporaire. Sa durée de vie dépend de la config Asten (généralement plusieurs jours).

---

## Format du fichier EAN

Texte brut, **un EAN par ligne** :

```
3017620422003
4006381333108
8076809513753
# Les lignes commençant par # sont ignorées (commentaires)
# Les lignes vides aussi
```

- Les EAN doivent être complets (généralement 13 chiffres pour EAN-13)
- Pas besoin de quoter ou échapper
- Encodage UTF-8 ou ASCII (les chiffres seuls fonctionnent partout)

---

## Configuration `.env`

Le fichier `.env` (créé automatiquement à partir de `.env.example` lors de l'install) contient :

| Variable | Défaut | Description |
|----------|--------|-------------|
| `ASTEN_BASE_URL` | `https://mdac142.astenretail.com` | URL du tenant Asten (à adapter selon ton magasin) |
| `THROTTLE_MS` | `1500` | Délai en ms entre chaque EAN (1500 = équilibré) |
| `MAX_CONSECUTIVE_ERRORS` | `3` | Seuil d'alerte pour erreurs successives (le script continue) |

**Pour adapter à un autre magasin/tenant** : ouvre `.env` avec un éditeur de texte et change `ASTEN_BASE_URL=https://TON_TENANT.astenretail.com`.

---

## Pendant le run

L'affichage est ligne-par-ligne, lisible et coloré :

```
>> Traitement de 6 EAN
   Magasin : https://mdac142.astenretail.com

[1/6]  [OK]  3017620422003  NUTELLA POT 750G       (1.4s)
[2/6]  [--]  4006381333108  introuvable dans le catalogue
[3/6]  [OK]  3616096746516  MFP PETIT POIS         (1.6s)
[4/6]  [OK]  3616096746615  MFP HARICOTS VERTS     (1.5s)
[5/6]  [--]  8076809513753  introuvable dans le catalogue
[6/6]  [OK]  3263856742914  AUC MAQUEREAUX         (1.4s)

>> Termine en 12.3s
   [OK]  4 ajoutes
   [--]  2 non trouves

La fenetre Chromium reste ouverte. Tu peux verifier la liste, ajuster, ou
cliquer "Generer PDF". Ferme la fenetre Chromium quand tu as fini.
```

**Légende des statuts** :
- `[OK]` (vert) → article ajouté avec succès, nom du produit affiché à droite
- `[--]` (jaune) → EAN introuvable dans le catalogue de ton magasin
- `[xN]` (jaune) → plusieurs produits matchent (rare, vérification manuelle conseillée)
- `[XX]` (rouge) → erreur technique (un screenshot est sauvé dans `errors/` pour diagnostic)

**À la fin** : la fenêtre Chromium reste **ouverte** pour te laisser :
- Vérifier la liste d'articles ajoutés
- Ajuster manuellement si besoin
- Cliquer **"Générer PDF"** quand tu es prêt à imprimer

Quand tu fermes la fenêtre Chromium normalement (croix), le terminal se ferme automatiquement.

---

## Sortie et rapport

À la fin du run, plusieurs fichiers sont générés dans le dossier du projet :

| Fichier | Description |
|---------|-------------|
| `report.csv` | Détail ligne par ligne. Colonnes : `ean`, `status`, `label`, `timestamp`, `note`. Ouvrable dans Excel/LibreOffice. |
| `summary.md` | Résumé visuel des stats avec listes des EAN par catégorie. S'ouvre auto à la fin. |
| `errors/*.png` | Screenshots automatiques des EAN qui ont planté techniquement. |

Une **notification système** + un **beep terminal** signalent la fin du run.

---

## Reprise après interruption

Si le script est interrompu (Ctrl+C, perte réseau, fermeture du terminal...), relance simplement avec **le même fichier**. Le script détectera le `report.csv` existant et te proposera :

```
? Un report.csv existe deja. [r]eprendre / [n]ouveau / [a]nnuler ?
```

- `r` → saute les EAN déjà marqués `success` et reprend là où ça s'était arrêté
- `n` → écrase le report et recommence à zéro
- `a` → annule le run

---

## Re-capturer la session manuellement

Si la session Asten expire ou que tu changes de compte, tu peux forcer une nouvelle capture sans attendre que `start.bat` détecte l'absence de `auth.json` :

```bash
pnpm auth
```

Une fenêtre Chromium s'ouvre. Connecte-toi, retour terminal + Entrée. La nouvelle session écrase l'ancienne.

> Pour basculer manuellement de session : supprime `auth.json` puis relance `start.bat` — il appellera automatiquement `pnpm auth`.

---

## Dépannage

### "Bouton Add products introuvable" / "Session expirée"

Ta session Asten a probablement expiré. Relance :
```bash
pnpm auth
```

### "Aucun EAN à traiter dans le fichier"

Vérifie que ton fichier contient bien des EAN (pas que des commentaires `#` ou des lignes vides) et qu'il est bien encodé en UTF-8.

### Chromium ne se télécharge pas / l'install échoue à `pnpm install`

Lance manuellement :
```bash
pnpm exec playwright install chromium
```

### Sur Linux, "Aucun outil de dialogue trouvé"

Installe `zenity` (le plus commun) :
```bash
sudo apt install zenity     # Ubuntu / Debian
sudo dnf install zenity     # Fedora
```

Ou passe directement le fichier en argument :
```bash
pnpm start /chemin/vers/eans.txt
```

### Les boutons d'Asten ont changé de nom / structure

Le script utilise des sélecteurs `ng-click` stables côté backend Asten (`add_products`, `search_filter()`, `select_all_items`) qui ne changent normalement pas avec les mises à jour cosmétiques. Si jamais Asten refait son interface en profondeur, il faudra mettre à jour `src/i18n.ts` et éventuellement les sélecteurs dans `src/main.ts`.

### Erreurs `[browser-error]` ou `502 Bad Gateway` au lancement

Ce sont des erreurs **côté serveur Asten** (502, undefined function...) — connues et sans impact sur le fonctionnement du script. Elles sont silencieusement ignorées une fois la page chargée.

---

## Architecture du projet (pour référence)

```
ean-bulk-add/
├── install.bat            # Installer Windows (winget + corepack)
├── install.sh             # Installer Mac/Linux (brew/apt/dnf/pacman + corepack)
├── start.bat              # Lanceur Windows (drag & drop ou dialogue)
├── start.sh               # Lanceur Mac/Linux
├── package.json           # Dépendances + scripts pnpm
├── tsconfig.json          # TypeScript strict
├── .env.example           # Template de configuration
├── .gitignore             # Exclut auth.json, report.csv, errors/, etc.
├── README.md              # Ce fichier
├── src/
│   ├── i18n.ts           # Patterns regex bilingues + sélecteurs ng-click stables
│   ├── auth.ts           # `pnpm auth` → capture session via storageState
│   ├── parser.ts         # Lecture fichier + dialogues OS-spécifiques
│   ├── report.ts         # Génération CSV + summary.md
│   ├── notify.ts         # Toast Windows + ouverture rapport + beep
│   └── main.ts           # Orchestration + boucle EAN + sortie ligne-par-ligne
├── eans/
│   └── sample.txt        # Exemple à remplacer par tes vrais EAN
└── errors/               # Screenshots de diagnostic (auto-créés)
```

---

## Pour les développeurs / mainteneurs

Si tu veux **modifier le code** ou **publier une nouvelle release**, lis le guide complet : **[MAINTENANCE.md](./MAINTENANCE.md)**.

Il couvre :
- Le setup du dev local
- Les conventions de commit
- Le workflow auto de release (`release.ps1` en 1 commande)
- Les étapes manuelles si le script auto plante
- La stratégie SemVer
- Les scénarios courants (Asten change l'UI, mise à jour deps, etc.)
- Le troubleshooting maintenance

---

## Licence et auteur

Outil interne. Pas de licence publique. Utilisation strictement privée pour le compte Asten Retail / RPOS associé.
