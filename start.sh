#!/usr/bin/env bash
# ===============================================================
#  EAN Bulk Add - Lanceur Unix (point d'entree unique)
#
#  Logique :
#    1. Si auth.json absent -> lance "pnpm auth" pour capturer la session
#    2. Puis lance "pnpm start" (avec ou sans fichier en argument)
#
#  Usage :
#    bash start.sh                       # ouvre un dialogue de selection
#    bash start.sh /chemin/vers/eans.txt # passage direct du fichier
#    ./start.sh                          # apres chmod +x start.sh
# ===============================================================

cd "$(dirname "$0")"

# ------ Etape 1 : verifie la presence de la session ------
if [ ! -f "auth.json" ]; then
    echo
    echo "================================================="
    echo "  Premiere connexion requise"
    echo "================================================="
    echo
    echo "Aucune session Asten n'a ete capturee sur cette machine."
    echo "Une fenetre Chromium va s'ouvrir : connecte-toi normalement,"
    echo "puis reviens ici et appuie sur Entree."
    echo

    if ! pnpm auth; then
        echo
        echo "[ERREUR] La capture de session a echoue."
        echo "Verifie que tu as bien installe le projet via install.sh."
        exit 1
    fi
fi

# ------ Etape 2 : lance le script principal ------
echo
if [ -z "$1" ]; then
    pnpm start
else
    pnpm start "$1"
fi
