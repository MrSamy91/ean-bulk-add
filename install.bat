@echo off
REM ===============================================================
REM  EAN Bulk Add - Installer Windows
REM
REM  Detecte / installe Node.js (via winget), active pnpm via
REM  corepack, installe les dependances et Chromium.
REM
REM  Usage : double-clic sur install.bat OU 'install.bat' en cmd
REM ===============================================================

setlocal enabledelayedexpansion
cd /d "%~dp0"

echo.
echo =================================================
echo   EAN Bulk Add - Installation Windows
echo =================================================
echo.

REM ------ Etape 1 : verifie si Node.js est installe ------
where node >nul 2>&1
if %errorlevel% equ 0 (
    for /f "tokens=*" %%v in ('node --version') do echo Node.js detecte : %%v
    goto NODE_OK
)

echo Node.js n'est pas installe.
echo.

REM Tente winget (disponible sur Windows 10/11 a jour)
where winget >nul 2>&1
if %errorlevel% equ 0 (
    echo Installation de Node.js LTS via winget...
    winget install OpenJS.NodeJS.LTS --silent --accept-source-agreements --accept-package-agreements
    if !errorlevel! neq 0 (
        echo.
        echo [ERREUR] L'installation winget a echoue.
        echo Telecharge Node.js LTS manuellement : https://nodejs.org/
        echo Puis relance install.bat.
        pause
        exit /b 1
    )
    echo.
    echo Node.js installe. IMPORTANT : ferme cette fenetre et reouvre un nouveau
    echo terminal pour que le PATH soit recharge, puis relance install.bat.
    pause
    exit /b 0
) else (
    echo winget n'est pas disponible sur ce systeme.
    echo.
    echo Telecharge et installe Node.js LTS depuis : https://nodejs.org/
    echo Puis relance install.bat.
    pause
    exit /b 1
)

:NODE_OK

REM ------ Etape 2 : active pnpm via corepack ------
echo.
echo Activation de pnpm via corepack...
call corepack enable
if %errorlevel% neq 0 (
    echo [AVERTISSEMENT] corepack enable a echoue. Tentative alternative via npm...
    call npm install -g pnpm
    if !errorlevel! neq 0 (
        echo [ERREUR] Impossible d'installer pnpm.
        pause
        exit /b 1
    )
)

call corepack prepare pnpm@latest --activate >nul 2>&1

for /f "tokens=*" %%v in ('pnpm --version 2^>nul') do echo pnpm detecte : %%v

REM ------ Etape 3 : installe les dependances + Chromium ------
echo.
echo Installation des dependances Node + Chromium (~180 Mo)...
echo (peut prendre 1-3 minutes au premier run)
echo.

call pnpm install
if %errorlevel% neq 0 (
    echo.
    echo [ERREUR] L'installation des dependances a echoue.
    pause
    exit /b 1
)

REM ------ Etape 4 : prepare le .env ------
if not exist .env (
    if exist .env.example (
        copy /Y .env.example .env >nul
        echo.
        echo Fichier .env cree a partir de .env.example
        echo Si ton tenant Asten n'est pas mdac142, edite .env pour adapter ASTEN_BASE_URL.
    )
) else (
    echo.
    echo Fichier .env deja present, on n'ecrase pas.
)

REM ------ Etape 5 : message de fin ------
echo.
echo =================================================
echo   Installation terminee avec succes !
echo =================================================
echo.
echo Pour utiliser : drag^&drop ton fichier .txt sur start.bat
echo                 OU double-clic sur start.bat
echo.
echo Au tout premier lancement, une fenetre Chromium s'ouvrira pour
echo que tu te connectes a Asten. Apres ca, plus rien a faire pendant
echo plusieurs jours - juste utiliser start.bat directement.
echo.
pause
