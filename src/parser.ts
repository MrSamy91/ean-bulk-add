/**
 * Parse le fichier d'EAN en argument ou demande via dialogue Windows.
 *
 * Priorite de selection du fichier (du plus rapide au fallback) :
 *   1. argv[2] = chemin passe en argument (drag & drop sur start.bat)
 *   2. eans/input.txt si present a la racine du projet
 *   3. Dialogue Windows (PowerShell + System.Windows.Forms) pour selectionner
 *
 * Format attendu : 1 EAN par ligne. Lignes vides et commentaires (#) ignores.
 */

import { readFileSync, existsSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { resolve } from 'node:path'
import chalk from 'chalk'

/**
 * Affiche un dialogue de selection de fichier .txt selon l'OS detecte.
 *
 * Implementations natives par plateforme (zero dependance npm) :
 *   - Windows : PowerShell + System.Windows.Forms.OpenFileDialog
 *   - macOS   : osascript (AppleScript built-in)
 *   - Linux   : zenity (commun mais pas universel - fallback gracieux)
 *
 * @returns le chemin absolu du fichier selectionne, ou null si annule/indisponible
 */
function pickFileDialog(): string | null {
  const platform = process.platform

  if (platform === 'win32') {
    // Le script PS doit etre sur une seule ligne (separateur ;) pour -Command
    const psCommand = [
      "Add-Type -AssemblyName System.Windows.Forms",
      "$d = New-Object System.Windows.Forms.OpenFileDialog",
      "$d.Filter = 'Fichiers texte (*.txt)|*.txt|Tous (*.*)|*.*'",
      "$d.Title = 'Selectionne le fichier des EAN'",
      "if ($d.ShowDialog() -eq 'OK') { Write-Host $d.FileName }",
    ].join('; ')

    try {
      const result = execSync(
        `powershell -NoProfile -STA -Command "${psCommand}"`,
        { encoding: 'utf8' }
      ).trim()
      return result || null
    } catch {
      return null
    }
  }

  if (platform === 'darwin') {
    // macOS : AppleScript natif via osascript
    try {
      const script = `osascript -e 'POSIX path of (choose file with prompt "Selectionne le fichier des EAN" of type {"txt", "public.plain-text"})'`
      const result = execSync(script, { encoding: 'utf8' }).trim()
      return result || null
    } catch {
      // L'utilisateur a annule (osascript exit 1) ou autre erreur
      return null
    }
  }

  if (platform === 'linux') {
    // Linux : zenity (Gnome) en priorite, kdialog en fallback
    try {
      const result = execSync(
        `zenity --file-selection --title="Selectionne le fichier des EAN" --file-filter="Fichiers texte | *.txt"`,
        { encoding: 'utf8' }
      ).trim()
      return result || null
    } catch {
      // zenity absent ou utilisateur a annule, on tente kdialog (KDE)
      try {
        const result = execSync(
          `kdialog --getopenfilename . "*.txt|Fichiers texte"`,
          { encoding: 'utf8' }
        ).trim()
        return result || null
      } catch {
        // Ni zenity ni kdialog : on guide l'utilisateur
        console.error(chalk.yellow(
          '   Aucun outil de dialogue trouve (installe zenity ou kdialog),'
        ))
        console.error(chalk.yellow(
          '   ou passe le chemin du fichier en argument :'
        ))
        console.error(chalk.gray('   pnpm start /chemin/vers/eans.txt'))
        return null
      }
    }
  }

  return null
}

/**
 * Recupere le chemin du fichier EAN a traiter selon la priorite definie.
 */
export function getInputPath(): string {
  // 1. Argument CLI (drag & drop ou pnpm start chemin)
  const argPath = process.argv[2]
  if (argPath && existsSync(argPath)) {
    console.log(chalk.gray(`-> Fichier recu en argument: ${argPath}`))
    return resolve(argPath)
  }

  // 2. Fichier par defaut dans le projet
  const defaultPath = resolve('eans/input.txt')
  if (existsSync(defaultPath)) {
    console.log(chalk.gray(`-> Fichier par defaut: ${defaultPath}`))
    return defaultPath
  }

  // 3. Dialogue Windows en dernier recours
  console.log(chalk.cyan('?  Aucun fichier en argument ni eans/input.txt trouve.'))
  console.log(chalk.cyan('   Selectionne un fichier .txt avec les EAN...'))
  const dialogPath = pickFileDialog()
  if (dialogPath && existsSync(dialogPath)) {
    return dialogPath
  }

  console.error(chalk.red('X Aucun fichier selectionne. Abandon.'))
  process.exit(1)
}

/**
 * Lit le fichier et retourne la liste des EAN nettoyes.
 * - Trim chaque ligne
 * - Ignore les lignes vides
 * - Ignore les lignes de commentaire (# en premier caractere)
 */
export function parseEans(filePath: string): string[] {
  const raw = readFileSync(filePath, 'utf8')
  const eans = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))

  console.log(chalk.green(`OK ${eans.length} EAN charges depuis ${filePath}`))
  return eans
}
