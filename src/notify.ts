/**
 * Actions post-run : ouvrir un fichier, toast Windows, beep terminal.
 *
 * On utilise `node-notifier` pour les toast Windows (gere SnoreToast en interne)
 * et `start ""` via cmd.exe pour ouvrir le rapport dans l'app par defaut
 * (Excel pour le CSV, l'editeur Markdown pour le MD).
 */

import { execSync } from 'node:child_process'
import notifier from 'node-notifier'
import { resolve } from 'node:path'

/**
 * Ouvre un fichier avec l'application par defaut de Windows.
 * Le double quote vide apres `start` est le titre de la fenetre, requis pour
 * que `start` ne confonde pas le chemin avec un titre quand il y a des espaces.
 */
export function openFile(filePath: string): void {
  try {
    const absPath = resolve(filePath)
    execSync(`start "" "${absPath}"`, { shell: 'cmd.exe' })
  } catch (err) {
    console.error('Impossible d\'ouvrir le fichier :', err)
  }
}

/**
 * Affiche une notification toast Windows + beep terminal.
 * Le `\x07` (BEL) est un beep ASCII universel qui marche dans cmd et Windows Terminal.
 */
export function notify(title: string, message: string): void {
  notifier.notify({
    title,
    message,
    sound: true, // son systeme Windows
    wait: false,
  })
  // Beep en plus, au cas ou la notif silencieuse a ete configuree au niveau OS
  process.stdout.write('\x07')
}
