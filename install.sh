#!/usr/bin/env bash
# ===============================================================
#  EAN Bulk Add - Installer macOS / Linux
#
#  Detecte la plateforme (Mac vs Linux + distribution), installe
#  Node.js si absent, active pnpm via corepack, installe les
#  dependances et Chromium.
#
#  Usage : bash install.sh
# ===============================================================

set -e

cd "$(dirname "$0")"

echo
echo "================================================="
echo "  EAN Bulk Add - Installation Unix"
echo "================================================="
echo

# ------ Detection de la plateforme ------
OS_NAME="$(uname -s)"
case "$OS_NAME" in
    Linux*)   PLATFORM="linux" ;;
    Darwin*)  PLATFORM="mac" ;;
    *)
        echo "[ERREUR] OS non supporte : $OS_NAME"
        echo "Cet installer fonctionne sur macOS et Linux uniquement."
        exit 1
        ;;
esac

echo "Plateforme detectee : $PLATFORM"
echo

# ------ Etape 1 : Node.js ------
if command -v node >/dev/null 2>&1; then
    echo "Node.js detecte : $(node --version)"
else
    echo "Node.js n'est pas installe."
    echo

    if [ "$PLATFORM" = "mac" ]; then
        # macOS : Homebrew
        if command -v brew >/dev/null 2>&1; then
            echo "Installation de Node.js via Homebrew..."
            brew install node
        else
            echo "[ERREUR] Homebrew n'est pas installe."
            echo
            echo "Installe Homebrew d'abord avec :"
            echo '  /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"'
            echo
            echo "Puis relance ce script."
            exit 1
        fi

    elif [ "$PLATFORM" = "linux" ]; then
        # Linux : detecte le package manager
        if command -v apt-get >/dev/null 2>&1; then
            echo "Installation via apt (Ubuntu/Debian)..."
            curl -fsSL https://deb.nodesource.com/setup_lts.x | sudo -E bash -
            sudo apt-get install -y nodejs

        elif command -v dnf >/dev/null 2>&1; then
            echo "Installation via dnf (Fedora/RHEL)..."
            sudo dnf install -y nodejs npm

        elif command -v yum >/dev/null 2>&1; then
            echo "Installation via yum (CentOS)..."
            curl -fsSL https://rpm.nodesource.com/setup_lts.x | sudo bash -
            sudo yum install -y nodejs

        elif command -v pacman >/dev/null 2>&1; then
            echo "Installation via pacman (Arch)..."
            sudo pacman -S --noconfirm nodejs npm

        elif command -v zypper >/dev/null 2>&1; then
            echo "Installation via zypper (openSUSE)..."
            sudo zypper install -y nodejs

        else
            echo "[ERREUR] Aucun gestionnaire de paquets reconnu (apt/dnf/yum/pacman/zypper)."
            echo "Installe Node.js LTS manuellement : https://nodejs.org/"
            exit 1
        fi
    fi

    echo "Node.js installe : $(node --version)"
fi

# ------ Etape 2 : pnpm via corepack ------
echo
echo "Activation de pnpm via corepack..."
if ! corepack enable 2>/dev/null; then
    echo "[AVERTISSEMENT] corepack enable a echoue. Tentative via npm..."
    npm install -g pnpm
fi

corepack prepare pnpm@latest --activate >/dev/null 2>&1 || true

if ! command -v pnpm >/dev/null 2>&1; then
    echo "[ERREUR] Impossible d'installer pnpm."
    exit 1
fi

echo "pnpm detecte : $(pnpm --version)"

# ------ Etape 3 : dependances + Chromium ------
echo
echo "Installation des dependances Node + Chromium (~180 Mo)..."
echo "(peut prendre 1-3 minutes au premier run)"
echo

pnpm install

# ------ Etape 4 : .env ------
if [ ! -f .env ]; then
    if [ -f .env.example ]; then
        cp .env.example .env
        echo
        echo "Fichier .env cree a partir de .env.example"
        echo "Si ton tenant Asten n'est pas mdac142, edite .env pour adapter ASTEN_BASE_URL."
    fi
else
    echo
    echo "Fichier .env deja present, on n'ecrase pas."
fi

# ------ Etape 5 : rend start.sh executable ------
if [ -f start.sh ]; then
    chmod +x start.sh
fi

# ------ Etape 6 : message de fin ------
echo
echo "================================================="
echo "  Installation terminee avec succes !"
echo "================================================="
echo
echo "Pour utiliser, lance simplement :"
echo
echo "  bash start.sh                       # ouvre un dialogue de selection"
echo "  bash start.sh /chemin/vers/eans.txt # avec un fichier specifique"
echo
echo "Au tout premier lancement, une fenetre Chromium s'ouvrira pour"
echo "que tu te connectes a Asten. Apres ca, plus rien a faire pendant"
echo "plusieurs jours - juste lancer start.sh directement."
echo
