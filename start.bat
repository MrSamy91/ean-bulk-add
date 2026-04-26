@echo off
REM ===============================================================
REM  EAN Bulk Add - Lanceur Windows (point d'entree unique)
REM
REM  Logique :
REM    1. Si auth.json absent -> lance "pnpm auth" pour capturer la session
REM    2. Puis lance "pnpm start" (avec ou sans fichier en argument)
REM
REM  Usage :
REM    - Drag & drop d'un .txt sur start.bat
REM    - Double-clic sur start.bat (ouvre un dialogue de selection)
REM ===============================================================

cd /d "%~dp0"

REM ------ Etape 1 : verifie la presence de la session ------
if not exist "auth.json" (
    echo.
    echo =================================================
    echo   Premiere connexion requise
    echo =================================================
    echo.
    echo Aucune session Asten n'a ete capturee sur cette machine.
    echo Une fenetre Chromium va s'ouvrir : connecte-toi normalement,
    echo puis reviens ici et appuie sur Entree.
    echo.

    call pnpm auth
    if errorlevel 1 (
        echo.
        echo [ERREUR] La capture de session a echoue.
        echo Verifie que tu as bien installe le projet via install.bat.
        pause
        exit /b 1
    )
)

REM ------ Etape 2 : lance le script principal ------
echo.
if "%~1"=="" (
    call pnpm start
) else (
    call pnpm start "%~1"
)

echo.
echo Appuyez sur une touche pour fermer cette fenetre...
pause >nul
