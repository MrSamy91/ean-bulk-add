# ===============================================================
#  build-portable.ps1
#
#  Construit un bundle Windows portable autonome de ean-bulk-add :
#    - Node.js portable (zip officiel, sans installer)
#    - node_modules pre-installes
#    - Tous les fichiers du projet
#    - Configure pour utiliser Microsoft Edge (deja sur Windows 10/11)
#      via channel:'msedge' de Playwright -> pas besoin de Chromium
#
#  Output : ean-bulk-add-portable.zip a la racine du projet
#
#  Usage : powershell -ExecutionPolicy Bypass -File .\build-portable.ps1
#  ou simplement : double-clic sur build-portable.ps1 (apres autorisation)
# ===============================================================

$ErrorActionPreference = "Stop"

$ROOT = $PSScriptRoot
$DIST = Join-Path $ROOT "dist-portable"
$ZIP_PATH = Join-Path $ROOT "ean-bulk-add-portable.zip"

# Version Node.js a embarquer (LTS recente)
$NODE_VERSION = "v22.19.0"
$NODE_URL = "https://nodejs.org/dist/$NODE_VERSION/node-$NODE_VERSION-win-x64.zip"
$NODE_CACHE = Join-Path $env:TEMP "node-portable-$NODE_VERSION.zip"

Write-Host ""
Write-Host "================================================="
Write-Host "  Build portable Windows ean-bulk-add"
Write-Host "================================================="
Write-Host ""

# ------ Etape 1 : nettoyage prealable ------
if (Test-Path $DIST) {
    Write-Host "Nettoyage de l'ancien dist-portable..."
    Remove-Item $DIST -Recurse -Force
}
New-Item -ItemType Directory -Path $DIST | Out-Null

if (Test-Path $ZIP_PATH) {
    Remove-Item $ZIP_PATH -Force
}

# ------ Etape 2 : telechargement Node.js portable ------
if (-not (Test-Path $NODE_CACHE)) {
    Write-Host "Telechargement de Node.js $NODE_VERSION (~30 MB)..."
    Invoke-WebRequest -Uri $NODE_URL -OutFile $NODE_CACHE -UseBasicParsing
} else {
    Write-Host "Node.js $NODE_VERSION deja en cache : $NODE_CACHE"
}

# ------ Etape 3 : extraction Node ------
Write-Host "Extraction de Node.js..."
$nodeTemp = Join-Path $env:TEMP "node-extract-$(Get-Random)"
New-Item -ItemType Directory -Path $nodeTemp | Out-Null
Expand-Archive -Path $NODE_CACHE -DestinationPath $nodeTemp -Force

$nodeExtracted = Get-ChildItem $nodeTemp | Select-Object -First 1
Move-Item -Path $nodeExtracted.FullName -Destination (Join-Path $DIST "node")
Remove-Item $nodeTemp -Recurse -Force

# ------ Etape 4 : copie des fichiers source ------
Write-Host "Copie des fichiers source..."
$filesToCopy = @(
    "package.json",
    "pnpm-lock.yaml",
    "tsconfig.json",
    "src",
    "eans"
)
foreach ($f in $filesToCopy) {
    $src = Join-Path $ROOT $f
    if (Test-Path $src) {
        Copy-Item -Path $src -Destination $DIST -Recurse -Force
    }
}

# Cree les dossiers vides necessaires
New-Item -ItemType Directory -Path (Join-Path $DIST "errors") -Force | Out-Null

# ------ Etape 5 : install des deps SANS Chromium ------
Write-Host "Installation des dependances (skip Chromium)..."
$env:PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD = "1"
Push-Location $DIST
try {
    & pnpm install --ignore-scripts 2>&1 | Out-Host
    if ($LASTEXITCODE -ne 0) {
        throw "pnpm install a echoue (exit code $LASTEXITCODE)"
    }
} finally {
    Pop-Location
    Remove-Item Env:PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD
}

# ------ Etape 6 : config .env portable ------
Write-Host "Generation du .env portable..."
$envContent = @"
# Mode portable : utilise Microsoft Edge (preinstall sur Windows 10/11)
# au lieu de Chromium bundled (gain ~180 MB et zero install requis)
PLAYWRIGHT_CHANNEL=msedge

# URL de base du tenant Asten Retail (sans / final)
# IMPORTANT : remplace YOUR_TENANT par l'identifiant de ton magasin
ASTEN_BASE_URL=https://YOUR_TENANT.astenretail.com

# Parametres standards
THROTTLE_MS=1500
MAX_CONSECUTIVE_ERRORS=3
"@
[System.IO.File]::WriteAllText((Join-Path $DIST ".env"), $envContent, [System.Text.UTF8Encoding]::new($false))

# ------ Etape 7 : start.bat portable ------
Write-Host "Generation du start.bat portable..."
$startBat = @'
@echo off
REM ===============================================================
REM  EAN Bulk Add - Lanceur portable (sans install)
REM
REM  Utilise le Node.js bundle dans node/ et Microsoft Edge system
REM  via PLAYWRIGHT_CHANNEL=msedge dans .env. Aucun droit admin requis.
REM ===============================================================

cd /d "%~dp0"

REM Met le Node portable en tete du PATH (priorite sur le system)
set "PATH=%~dp0node;%PATH%"

REM Empeche Playwright de chercher Chromium ailleurs (on utilise Edge)
set "PLAYWRIGHT_BROWSERS_PATH=0"

REM Etape 1 : capture session si absente
if not exist "auth.json" (
    echo.
    echo =================================================
    echo   Premiere connexion requise
    echo =================================================
    echo.
    echo Une fenetre Microsoft Edge va s'ouvrir.
    echo Connecte-toi a Asten normalement, puis reviens ici et appuie sur Entree.
    echo.
    node "%~dp0node_modules\tsx\dist\cli.mjs" "%~dp0src\auth.ts"
    if errorlevel 1 (
        echo.
        echo [ERREUR] La capture de session a echoue.
        pause
        exit /b 1
    )
)

REM Etape 2 : lance le main avec ou sans fichier en argument
echo.
if "%~1"=="" (
    node "%~dp0node_modules\tsx\dist\cli.mjs" "%~dp0src\main.ts"
) else (
    node "%~dp0node_modules\tsx\dist\cli.mjs" "%~dp0src\main.ts" "%~1"
)

echo.
echo Appuyez sur une touche pour fermer cette fenetre...
pause >nul
'@
[System.IO.File]::WriteAllText((Join-Path $DIST "start.bat"), $startBat, [System.Text.Encoding]::ASCII)

# ------ Etape 8 : README portable specifique ------
Write-Host "Generation du README-portable.md..."
$readmeContent = @'
# EAN Bulk Add - Version Portable

Bundle 100% autonome pour Windows. **Aucun install, aucun droit admin requis.**

## Contenu

- `node/` : Node.js v22 portable (binaire, pas un installer)
- `node_modules/` : dependances pre-installees
- `src/` : code source TypeScript
- `start.bat` : lanceur (point d'entree unique)
- `.env` : configuration (URL tenant, etc.)

## Pre-requis sur le PC cible

- Windows 10 ou 11
- Microsoft Edge installe (par defaut sur Win10/11) OU Google Chrome
- Espace disque : ~250 MB extrait

**Aucune connexion internet requise** une fois le bundle copie.

## Mise en route

1. Copie le dossier extrait sur le PC (USB / partage reseau / etc.)
2. Edite `.env` avec un editeur de texte :
   - Remplace `YOUR_TENANT` par ton identifiant Asten (ex: `mdac142`)
   - Si tu prefereres Chrome a Edge : change `PLAYWRIGHT_CHANNEL=msedge` en `chrome`
3. **Drag & drop** ton fichier `.txt` (1 EAN par ligne) sur `start.bat`
   OU **double-clic sur start.bat** et choisis le fichier dans le dialogue

## Premier lancement

Au tout premier run, une fenetre Edge s'ouvre pour que tu te connectes a Asten.
Connecte-toi normalement, puis reviens dans le terminal et appuie sur Entree.
La session est sauvegardee dans `auth.json` pour les runs suivants (plusieurs jours).

## Pourquoi pas Chromium bundled ?

Microsoft Edge est preinstall sur Windows 10/11 et est base sur Chromium :
Playwright peut le piloter via le channel `msedge`. Cela economise 180 MB
et evite tout download au premier run (impossible si reseau restreint).

## Troubleshooting

**"node n'est pas reconnu en tant que commande..."**
> Le PATH local n'a pas ete pris en compte. Verifie que tu as bien
> double-clique sur `start.bat` dans le dossier extrait, pas un raccourci.

**"L'application ne peut pas s'ouvrir : Edge introuvable"**
> Edit `.env` et change en `PLAYWRIGHT_CHANNEL=chrome` si Chrome est installe.
> Sinon installe Edge (gratuit, sans admin via Microsoft Store).

**"X Bouton Add products introuvable"**
> Ta session Asten a expire. Supprime `auth.json` et relance `start.bat`,
> tu pourras te reconnecter.
'@
[System.IO.File]::WriteAllText((Join-Path $DIST "README-portable.md"), $readmeContent, [System.Text.UTF8Encoding]::new($false))

# ------ Etape 9 : zip ------
Write-Host "Creation du ZIP final..."
Compress-Archive -Path "$DIST\*" -DestinationPath $ZIP_PATH -CompressionLevel Optimal

$zipSize = [math]::Round((Get-Item $ZIP_PATH).Length / 1MB, 1)

Write-Host ""
Write-Host "================================================="
Write-Host "  BUILD TERMINE"
Write-Host "================================================="
Write-Host ""
Write-Host "Bundle non-compresse : $DIST"
Write-Host "Archive ZIP          : $ZIP_PATH"
Write-Host "Taille ZIP           : $zipSize MB"
Write-Host ""
Write-Host "Pour deployer sur le PC restreint :"
Write-Host "  1. Copie ean-bulk-add-portable.zip sur le PC (USB / partage)"
Write-Host "  2. Extraire le ZIP n'importe ou (Bureau, Documents...)"
Write-Host "  3. Edite .env pour adapter ASTEN_BASE_URL"
Write-Host "  4. Drag&drop ton .txt sur start.bat"
Write-Host ""
