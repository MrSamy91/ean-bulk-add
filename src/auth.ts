/**
 * Capture la session de connexion a Asten Retail.
 *
 * Lance un Chromium visible, attend que l'utilisateur se connecte
 * manuellement (pas de credentials en dur, contourne 2FA/captcha si un
 * jour ils en ajoutent), puis sauvegarde tous les cookies + localStorage
 * dans `auth.json`. Les runs futurs reutilisent ce fichier sans avoir a
 * se reconnecter, jusqu'a ce que la session cote serveur expire.
 *
 * Lancement : pnpm auth
 */

import { chromium } from 'playwright'
import { config } from 'dotenv'
import { resolve } from 'node:path'
import readline from 'node:readline/promises'
import { stdin as input, stdout as output } from 'node:process'
import chalk from 'chalk'

config()

const BASE_URL = process.env.ASTEN_BASE_URL
if (!BASE_URL) {
  console.error(chalk.red('X ASTEN_BASE_URL non defini dans .env'))
  console.error(chalk.gray('  Copie .env.example en .env et adapte le tenant.'))
  process.exit(1)
}

async function captureAuth() {
  // PLAYWRIGHT_CHANNEL permet d'utiliser un navigateur deja installe (msedge,
  // chrome) au lieu de Chromium bundled. Utile en mode portable / restreint.
  const channel = process.env.PLAYWRIGHT_CHANNEL
  const browserName = channel ? `${channel} (system)` : 'Chromium'
  console.log(chalk.cyan(`> Lancement de ${browserName}...`))

  const browser = await chromium.launch({
    headless: false,
    ...(channel ? { channel } : {}),
  })
  const context = await browser.newContext()
  const page = await context.newPage()

  console.log(chalk.cyan(`> Ouverture de ${BASE_URL}`))
  await page.goto(BASE_URL!)

  // L'utilisateur se connecte a la main dans la fenetre Chromium
  console.log(chalk.yellow('\n!! CONNECTE-TOI MAINTENANT dans la fenetre Chromium ouverte.'))
  console.log(chalk.yellow('   Une fois connecte et que tu vois le dashboard, reviens ici.\n'))

  const rl = readline.createInterface({ input, output })
  await rl.question(chalk.green('Appuie sur Entree quand tu es bien connecte: '))
  rl.close()

  // Sauvegarde de l'etat (cookies + localStorage + sessionStorage)
  const authPath = resolve('auth.json')
  await context.storageState({ path: authPath })
  console.log(chalk.green(`OK Session sauvegardee dans ${authPath}`))
  console.log(chalk.gray('   (les futurs runs utiliseront ce fichier automatiquement)'))

  await browser.close()
}

captureAuth().catch((err) => {
  console.error(chalk.red('Erreur:'), err)
  process.exit(1)
})
