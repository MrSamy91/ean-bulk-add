# Guide de maintenance — ean-bulk-add

> Ce document est destiné au **développeur/mainteneur** du projet (toi, futur toi, ou un dev qui prendrait la suite). Pour la doc utilisateur, voir [README.md](./README.md).

Ce guide couvre **tout ce qu'il faut savoir** pour faire évoluer le projet et publier une nouvelle version, même si tu n'as pas touché au code depuis 6 mois.

---

## Table des matières

1. [Quick reference (cheatsheet)](#quick-reference-cheatsheet)
2. [Mise en place du dev local](#mise-en-place-du-dev-local)
3. [Workflow de développement](#workflow-de-développement)
4. [Conventions de commit](#conventions-de-commit)
5. [Publier une nouvelle release (workflow auto)](#publier-une-nouvelle-release-workflow-auto)
6. [Publier manuellement (si le script auto plante)](#publier-manuellement-si-le-script-auto-plante)
7. [Stratégie de versioning (SemVer)](#stratégie-de-versioning-semver)
8. [Scénarios courants](#scénarios-courants)
9. [Troubleshooting maintenance](#troubleshooting-maintenance)
10. [Architecture rapide pour se rappeler](#architecture-rapide-pour-se-rappeler)

---

## Quick reference (cheatsheet)

```bash
# Cloner / setup local (1 fois)
git clone https://github.com/MrSamy91/ean-bulk-add.git
cd ean-bulk-add
pnpm install

# Modifier le code, vérifier que ça compile
pnpm typecheck

# Tester localement
pnpm start eans/sample.txt

# Commit + push
git add .
git commit -m "fix: description courte"
git push

# Release une nouvelle version (auto)
powershell -ExecutionPolicy Bypass -File .\release.ps1
# (te demande la version vX.Y.Z, fait tout le reste)
```

---

## Mise en place du dev local

### Sur ton PC dev

1. **Clone le repo** :
   ```bash
   cd c:/dev/  # ou ton dossier de projets
   git clone https://github.com/MrSamy91/ean-bulk-add.git
   cd ean-bulk-add
   ```

2. **Vérifie les prérequis** :
   ```bash
   node --version    # >= 20.x
   pnpm --version    # >= 9.x (sinon : corepack enable)
   gh --version      # GitHub CLI
   gh auth status    # vérifie que tu es loggé sur le bon compte (MrSamy91)
   ```

3. **Installe les deps** :
   ```bash
   pnpm install
   # Ça installe aussi Chromium automatiquement via le postinstall script
   ```

4. **Configure ton `.env`** :
   ```bash
   cp .env.example .env
   # Édite .env : remplace YOUR_TENANT par ton vrai tenant Asten
   ```

5. **Capture ta session une fois** :
   ```bash
   pnpm auth
   ```

### Tester localement

```bash
pnpm start eans/sample.txt
# ou avec un vrai fichier :
pnpm start /chemin/vers/mes-eans.txt
```

---

## Workflow de développement

```
1. Crée une branche (optionnel pour les petites modifs)
   git checkout -b fix/nom-du-fix

2. Modifie le code dans src/

3. Vérifie que ça compile
   pnpm typecheck

4. Teste avec quelques EAN réels
   pnpm start eans/mes-eans-test.txt

5. Commit avec un message clair
   git add .
   git commit -m "fix: description courte"

6. Si tu es sur une branche, merge sur main
   git checkout main
   git merge fix/nom-du-fix

7. Push
   git push

8. Si la modif justifie une nouvelle version distribuée :
   powershell -ExecutionPolicy Bypass -File .\release.ps1
```

> **Astuce** : pour les petites modifs (1-2 lignes), commit directement sur `main`. Pour les gros changements, utilise une branche.

---

## Conventions de commit

Format **Conventional Commits**, max 5 mots, en franglish (cf. CLAUDE.md global) :

| Préfixe | Quand l'utiliser | Exemple |
|---------|-------------------|---------|
| `feat:` | Nouvelle fonctionnalité | `feat: add resume mode` |
| `fix:` | Correction de bug | `fix: search button selector` |
| `refactor:` | Refacto sans changement de comportement | `refactor: extract findClickable` |
| `docs:` | Mise à jour de la doc | `docs: add troubleshooting` |
| `chore:` | Maintenance (deps, build, etc.) | `chore: bump playwright` |
| `perf:` | Amélioration de perf | `perf: parallel result count` |
| `style:` | Formatage, espaces (pas de code change) | `style: format with prettier` |

**Règle d'or** : pas de mention de tiers (Claude, IA, etc.) dans les commits — règle CLAUDE.md.

---

## Publier une nouvelle release (workflow auto)

**99% des cas** : tu lances `release.ps1` et c'est tout.

```powershell
powershell -ExecutionPolicy Bypass -File .\release.ps1
```

Le script va :
1. Vérifier que le repo est propre (rien à commit)
2. Vérifier que `gh` est authentifié
3. Te montrer les dernières releases (pour t'aider à choisir le numéro)
4. Te demander la nouvelle version (format `vX.Y.Z`)
5. Push tes commits sur main
6. Builder le bundle portable (`build-portable.ps1`)
7. Créer la release GitHub avec :
   - Le ZIP portable en asset téléchargeable
   - Les notes auto-générées depuis tes commits

À la fin tu as l'URL de la release. C'est tout.

### Cas particuliers

- **Si le repo a des changements non commit** : le script s'arrête. Commit d'abord avec `git add . && git commit -m "..."`.
- **Si la version existe déjà** : le script s'arrête. Choisis un numéro plus élevé.
- **Si le build échoue** : le script s'arrête, tu vois l'erreur. Voir [Troubleshooting](#troubleshooting-maintenance).

---

## Publier manuellement (si le script auto plante)

Si `release.ps1` ne marche pas pour une raison X, voici toutes les étapes manuelles :

### 1. Vérifier que tout est propre

```bash
git status                    # doit être clean
pnpm typecheck                # doit passer sans erreur
```

### 2. Push tes commits

```bash
git push
```

### 3. Builder le bundle portable

```powershell
powershell -ExecutionPolicy Bypass -File .\build-portable.ps1
```

Output : `ean-bulk-add-portable.zip` à la racine (~50 MB).

### 4. Créer la release GitHub

```bash
gh release create v1.0.1 ./ean-bulk-add-portable.zip --generate-notes --title "v1.0.1"
```

- Remplace `v1.0.1` par ta version
- `--generate-notes` génère les notes depuis l'historique git
- `--title` est le titre affiché sur la page

### 5. Vérifier

```bash
gh release view v1.0.1
# ou directement dans le navigateur :
# https://github.com/MrSamy91/ean-bulk-add/releases
```

---

## Stratégie de versioning (SemVer)

Format : `vMAJOR.MINOR.PATCH`

| Type | Quand incrémenter | Exemples |
|------|-------------------|----------|
| **PATCH** (`v1.0.0` → `v1.0.1`) | Bug fix, ajustement de sélecteur, typo | Asten change le texte d'un bouton, on adapte le regex |
| **MINOR** (`v1.0.0` → `v1.1.0`) | Nouvelle fonctionnalité compatible | Ajout d'un mode "verbose", support nouveau format de fichier |
| **MAJOR** (`v1.0.0` → `v2.0.0`) | Breaking change, refacto majeur | Asten refait totalement son UI, on doit tout réécrire |

> **En pratique** : commence par incrémenter PATCH pour la plupart des modifs. MINOR pour les vrais ajouts notables. MAJOR uniquement si quelqu'un qui mettrait à jour aurait besoin de RE-LIRE le README.

---

## Scénarios courants

### Asten a changé un texte de bouton (ou ajouté un nouveau)

1. Ouvre `src/i18n.ts`
2. Élargis le regex concerné (ex: `addProducts`) pour matcher la nouvelle variante
3. Si le bouton a un nouvel attribut `ng-click` distinct, ajoute un nouveau hint dans i18n.ts
4. Test avec `pnpm start eans/sample.txt`
5. Commit en `fix: support new button label`
6. Release en `v1.0.X` (incrément PATCH)

### Asten a refait toute la page Print Labels

C'est un breaking change.

1. Recapture une session : `pnpm auth`
2. Lance le script et regarde où ça plante
3. Le `dumpDebug()` du code va sauver un screenshot + HTML dans `errors/`
4. Inspecte le HTML pour identifier les nouveaux sélecteurs
5. Mets à jour `src/main.ts` (la fonction `processEan`) avec les nouveaux sélecteurs ng-click stables
6. Test exhaustif sur 5-10 EAN
7. Commit en `feat: support asten v3 ui`
8. Release en `v2.0.0` (incrément MAJOR)
9. Documente le changement dans le README ou créé un CHANGELOG.md

### Mise à jour des dépendances

```bash
pnpm outdated              # voir ce qui est vieux
pnpm update                # update mineur (compatible)
pnpm update --latest       # update majeur (peut être breaking)

# Après update :
pnpm typecheck             # vérifie que ça compile encore
pnpm start eans/sample.txt # vérifie que ça marche encore

git add . && git commit -m "chore: bump deps"
```

> ⚠️ Si tu update Playwright en majeur, pense aussi à `playwright install chromium` pour récupérer la nouvelle version de Chromium associée.

### Ajout d'une nouvelle variable de configuration `.env`

1. Ajoute la nouvelle variable dans `.env.example` (avec un commentaire qui explique)
2. Ajoute la lecture dans `src/main.ts` (ou autre fichier concerné) :
   ```ts
   const MA_NEW_VAR = process.env.MA_NEW_VAR ?? 'defaut'
   ```
3. Documente dans le README (section "Configuration `.env`")
4. Commit en `feat: add MA_NEW_VAR config`

### Ajout d'un nouveau magasin / tenant

Aucun changement de code requis ! Chaque utilisateur édite son propre `.env` avec son `ASTEN_BASE_URL`. Le code est déjà tenant-agnostic.

---

## Troubleshooting maintenance

### `release.ps1` : "Repo a des changements non commit"

→ Tu as oublié de commit avant de release. Fais :
```bash
git add . && git commit -m "..."
```

### `release.ps1` : "gh CLI non authentifié"

→ Lance :
```bash
gh auth login
```
Choisis GitHub.com, HTTPS, login via navigateur. Connecte-toi avec le compte `MrSamy91`.

### `build-portable.ps1` : échec du téléchargement de Node.js

→ Vérifie ta connexion internet. Le script télécharge depuis `https://nodejs.org/dist/`. Si bloqué :
1. Télécharge manuellement le ZIP : https://nodejs.org/dist/v22.19.0/node-v22.19.0-win-x64.zip
2. Place-le dans `%TEMP%\node-portable-v22.19.0.zip`
3. Relance `build-portable.ps1` (il va utiliser la version cache)

### `pnpm install` échoue

→ Supprime `node_modules/` et `pnpm-lock.yaml`, puis :
```bash
pnpm install
```

### `pnpm typecheck` plante avec des erreurs Playwright

→ Probablement une mise à jour majeure de Playwright qui a cassé quelque chose. Relance :
```bash
pnpm exec playwright --version
# Si version trop vieille :
pnpm update playwright
```

### Le bundle portable extrait ne lance pas Edge

→ Vérifie sur le PC cible :
1. Edge est-il installé ? `where msedge` (devrait montrer un chemin)
2. Le `.env` extrait contient bien `PLAYWRIGHT_CHANNEL=msedge` ?
3. Sinon essaye `PLAYWRIGHT_CHANNEL=chrome` si Chrome est installé

### La release GitHub échoue avec "tag already exists"

→ Tu as déjà release cette version. Choisis un numéro plus élevé. Pour debug :
```bash
git tag -l               # liste les tags locaux
gh release list          # liste les releases sur GitHub
```

Pour supprimer une release locale ratée :
```bash
git tag -d v1.0.1                                    # supprime le tag local
git push origin :refs/tags/v1.0.1                    # supprime le tag distant
gh release delete v1.0.1 --yes                       # supprime la release
```

---

## Architecture rapide pour se rappeler

```
ean-bulk-add/
├── src/                       # Code TypeScript (l'app elle-même)
│   ├── main.ts               # Boucle principale, orchestre tout
│   ├── auth.ts               # `pnpm auth` → capture la session Asten
│   ├── i18n.ts               # Regex bilingues + sélecteurs ng-click
│   ├── parser.ts             # Lit fichier EAN + dialogue OS
│   ├── report.ts             # CSV + summary.md
│   └── notify.ts             # Toast Win + ouverture rapport
│
├── install.bat / install.sh  # Setup machine (Node + pnpm + deps)
├── start.bat / start.sh      # Lanceur user (auth auto si besoin)
│
├── build-portable.ps1        # Build le ZIP portable Windows
├── release.ps1               # Workflow complet de release (auto)
│
├── .env.example              # Template config
├── .gitignore                # Exclut auth.json, .env, errors/, etc.
├── .gitattributes            # CRLF pour .bat, LF pour le reste
│
├── README.md                 # Doc utilisateur
└── MAINTENANCE.md            # Ce fichier (doc dev/release)
```

### Points clés de l'architecture

- **Sélecteurs basés sur `ng-click`** (cf. `i18n.ts`) car le texte des boutons varie entre EN/FR/i18n partielle d'Asten
- **Mode portable** : utilise Edge système au lieu de Chromium bundled (variable `PLAYWRIGHT_CHANNEL=msedge`)
- **Session persistante** dans `auth.json` (gitignored, durée plusieurs jours)
- **Report.csv append-only** pour résister aux Ctrl+C
- **Browser non fermé à la fin** pour permettre vérif manuelle + Generate PDF

---

## Contact / Repo

- **Repo** : https://github.com/MrSamy91/ean-bulk-add
- **Issues** : https://github.com/MrSamy91/ean-bulk-add/issues (si tu veux suivre les bugs publiquement)
- **Releases** : https://github.com/MrSamy91/ean-bulk-add/releases
