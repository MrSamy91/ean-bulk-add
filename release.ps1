# ===============================================================
#  release.ps1
#
#  Automatise tout le workflow de release :
#    1. Verifie que le working tree est propre (rien a commit)
#    2. Demande la nouvelle version (vX.Y.Z)
#    3. Push les commits sur main si besoin
#    4. Build le bundle portable
#    5. Cree une release GitHub avec :
#       - le ZIP portable en asset
#       - les notes auto-generees depuis les commits
#
#  Usage : powershell -ExecutionPolicy Bypass -File .\release.ps1
#  Pre-requis : gh CLI authentifie (gh auth status pour verifier)
# ===============================================================

$ErrorActionPreference = "Stop"
$ROOT = $PSScriptRoot

Write-Host ""
Write-Host "================================================="
Write-Host "  Release ean-bulk-add"
Write-Host "================================================="
Write-Host ""

# ------ Etape 1 : verifie working tree propre ------
$status = & git status --porcelain
if ($status) {
    Write-Host "[ERREUR] Repo a des changements non commit:" -ForegroundColor Red
    & git status --short
    Write-Host ""
    Write-Host "Commit d'abord :" -ForegroundColor Yellow
    Write-Host "  git add ."
    Write-Host "  git commit -m 'feat/fix: description'"
    exit 1
}

# ------ Etape 2 : verifie gh auth ------
$ghStatus = & gh auth status 2>&1
if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERREUR] gh CLI non authentifie. Lance 'gh auth login' d'abord." -ForegroundColor Red
    exit 1
}

# ------ Etape 3 : montre les dernieres releases ------
Write-Host "Dernieres releases :" -ForegroundColor Cyan
& gh release list --limit 5
Write-Host ""

# ------ Etape 4 : demande la nouvelle version ------
$version = Read-Host "Nouvelle version (format vX.Y.Z, ex: v1.0.1)"

if ($version -notmatch '^v\d+\.\d+\.\d+$') {
    Write-Host "[ERREUR] Format invalide. Doit etre vX.Y.Z (ex: v1.0.1)" -ForegroundColor Red
    exit 1
}

# Verifie que le tag n'existe pas deja
$existingTag = & git tag -l $version
if ($existingTag) {
    Write-Host "[ERREUR] Le tag $version existe deja localement." -ForegroundColor Red
    exit 1
}

# ------ Etape 5 : push les commits sur main si besoin ------
Write-Host ""
Write-Host "Push des commits sur main..."
& git push 2>&1 | Out-Host
if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERREUR] Push echoue." -ForegroundColor Red
    exit 1
}

# ------ Etape 6 : build du portable ------
Write-Host ""
Write-Host "Build du bundle portable (peut prendre 1-2 min)..."
& powershell -ExecutionPolicy Bypass -File (Join-Path $ROOT "build-portable.ps1")
if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERREUR] Build portable echoue." -ForegroundColor Red
    exit 1
}

$zip = Join-Path $ROOT "ean-bulk-add-portable.zip"
if (-not (Test-Path $zip)) {
    Write-Host "[ERREUR] ZIP non trouve apres build : $zip" -ForegroundColor Red
    exit 1
}

# ------ Etape 7 : cree la release GitHub ------
Write-Host ""
Write-Host "Creation de la release $version sur GitHub..."
& gh release create $version $zip --generate-notes --title $version
if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERREUR] La creation de la release a echoue." -ForegroundColor Red
    exit 1
}

# ------ Etape 8 : message final ------
Write-Host ""
Write-Host "================================================="  -ForegroundColor Green
Write-Host "  Release $version publiee !" -ForegroundColor Green
Write-Host "================================================="  -ForegroundColor Green
Write-Host ""
Write-Host "URL release : https://github.com/MrSamy91/ean-bulk-add/releases/tag/$version"
Write-Host "Telechargement direct ZIP :"
Write-Host "https://github.com/MrSamy91/ean-bulk-add/releases/download/$version/ean-bulk-add-portable.zip"
Write-Host ""
