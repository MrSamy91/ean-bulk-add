/**
 * Point d'entree principal du batch d'ajout d'EAN sur Asten Retail.
 *
 * Flow complet :
 *   1. Charge .env + verifie auth.json (la session capturee par `pnpm auth`)
 *   2. Recupere le fichier EAN (argv -> defaut -> dialogue Windows)
 *   3. Si report.csv existe : demande [r]eprendre / [n]ouveau / [a]nnuler
 *   4. Lance Chromium avec storageState (deja connecte)
 *   5. Navigue vers /administration/#!/print_labels
 *   6. Pour chaque EAN : clic Add products -> tape EAN -> Entree -> compte
 *      les resultats -> Add all page si exactement 1 -> sinon skip + log
 *   7. Genere summary.md, ouvre le rapport, notification + beep
 *
 * Lancement : pnpm start [chemin_fichier_optionnel]
 *           ou drag & drop d'un .txt sur start.bat
 */

import { chromium, Page, Locator } from 'playwright'
import { config } from 'dotenv'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import readline from 'node:readline/promises'
import { stdin as input, stdout as output } from 'node:process'
import chalk from 'chalk'

import { i18n } from './i18n.js'
import { getInputPath, parseEans } from './parser.js'
import {
  initReport,
  appendRow,
  loadProcessedEans,
  generateSummary,
  readAllRows,
  type Status,
} from './report.js'
import { openFile, notify } from './notify.js'

config()

const BASE_URL = process.env.ASTEN_BASE_URL
const THROTTLE_MS = parseInt(process.env.THROTTLE_MS ?? '1500', 10)
const MAX_CONSECUTIVE_ERRORS = parseInt(process.env.MAX_CONSECUTIVE_ERRORS ?? '3', 10)
const AUTH_PATH = resolve('auth.json')

if (!BASE_URL) {
  console.error(chalk.red('X ASTEN_BASE_URL non defini dans .env'))
  process.exit(1)
}
if (!existsSync(AUTH_PATH)) {
  console.error(chalk.red('X auth.json introuvable. Lance d\'abord : pnpm auth'))
  process.exit(1)
}

const TARGET_URL = `${BASE_URL}/administration/#!/print_labels`

// Flag one-shot : on dump le HTML du modal seulement la 1ere fois,
// pour diagnostic en cas de souci avec les selecteurs internes (champ EAN,
// bouton recherche, lignes de resultats). Inutile de spammer le dossier errors/.
let firstIterationDumped = false

/**
 * Petite question CLI utilitaire pour le mode reprise.
 */
async function ask(prompt: string): Promise<string> {
  const rl = readline.createInterface({ input, output })
  const answer = await rl.question(prompt)
  rl.close()
  return answer.trim().toLowerCase()
}

function sleep(ms: number): Promise<void> {
  return new Promise((res) => setTimeout(res, ms))
}

/**
 * Formate une duree (en ms) en chaine humaine type "1min 23s" ou "12.4s".
 */
function formatDuration(ms: number): string {
  const totalSec = ms / 1000
  if (totalSec < 60) return `${totalSec.toFixed(1)}s`
  const min = Math.floor(totalSec / 60)
  const sec = Math.round(totalSec - min * 60)
  return `${min}min ${sec}s`
}

// Flag pour activer/desactiver le relai des erreurs JS du navigateur dans le
// terminal. On le coupe pendant la boucle pour eviter que les erreurs flaky
// d'Asten (502, undefined function...) viennent polluer l'affichage propre.
let logBrowserNoise = true

/**
 * Localise le modal "Ajout produits" / "Add products" qui s'ouvre apres
 * le clic sur le bouton principal "Add products".
 *
 * On filtre sur le titre car AngularJS peut empiler plusieurs modals dans
 * le DOM, on veut etre sur de cibler le bon.
 */
function getModal(page: Page): Locator {
  return page
    .locator('.modal, [role="dialog"], [uib-modal-window], .modal-dialog')
    .filter({ hasText: i18n.modalTitle })
    .first()
}

/**
 * Trouve un element cliquable par son texte, en essayant plusieurs strategies.
 *
 * Necessaire pour les apps AngularJS ou les "boutons" peuvent etre :
 *   - de vrais <button>
 *   - des <a class="btn"> (Bootstrap-style)
 *   - des <div ng-click="..."> sans aucun role ARIA
 *   - des elements avec role="button" explicite
 *
 * Si `ngClickHint` est fourni, on tente d'abord `[ng-click*="${hint}"]` qui est
 * la strategie la plus robuste (l'identifiant interne du dev ne change pas avec
 * la langue ni les renaming UX, contrairement au texte visible).
 *
 * On tente chaque strategie et on retourne le premier element visible trouve.
 * Si rien n'est trouve apres toutes les strategies, throw une erreur claire.
 */
async function findClickable(
  scope: Page | Locator,
  textPattern: RegExp,
  label: string,
  ngClickHint?: string
): Promise<Locator> {
  const strategies: Array<{ name: string; locator: Locator }> = []

  // Strategie ULTIME : selecteur ng-click backend-stable (independant de la langue)
  if (ngClickHint) {
    strategies.push({
      name: `[ng-click*="${ngClickHint}"]`,
      locator: scope.locator(`[ng-click*="${ngClickHint}"]`),
    })
  }

  // Strategies texte/role classiques
  strategies.push(
    { name: 'role=button', locator: scope.getByRole('button', { name: textPattern }) },
    { name: 'role=link', locator: scope.getByRole('link', { name: textPattern }) },
    {
      name: '[role="button"]',
      locator: scope.locator('[role="button"]').filter({ hasText: textPattern }),
    },
    {
      name: 'button|a|[ng-click]',
      locator: scope
        .locator('button, a, [ng-click], [data-ng-click]')
        .filter({ hasText: textPattern }),
    },
    { name: 'getByText', locator: scope.getByText(textPattern, { exact: false }) }
  )

  for (const { name, locator } of strategies) {
    const count = await locator.count()
    if (count === 0) continue

    // Cherche le premier element visible (max 5 candidats par strategie)
    for (let i = 0; i < Math.min(count, 5); i++) {
      const candidate = locator.nth(i)
      if (await candidate.isVisible().catch(() => false)) {
        return candidate
      }
    }
  }

  throw new Error(`Element cliquable "${label}" introuvable (pattern: ${textPattern})`)
}

/**
 * Sauvegarde un screenshot + l'HTML brut pour diagnostiquer une page bloquee.
 * Tres utile quand un selecteur ne matche rien : on voit ce qu'il y a vraiment.
 */
async function dumpDebug(page: Page, label: string): Promise<void> {
  const ts = Date.now()
  const png = resolve('errors', `debug-${label}-${ts}.png`)
  const html = resolve('errors', `debug-${label}-${ts}.html`)
  try {
    await page.screenshot({ path: png, fullPage: true })
    const content = await page.content()
    const fs = await import('node:fs')
    fs.writeFileSync(html, content, 'utf8')
    console.log(chalk.yellow(`!! Diagnostic sauvegarde:\n  ${png}\n  ${html}`))
  } catch (err) {
    console.error(chalk.red('Erreur lors du dump diagnostic:'), err)
  }
}

/**
 * Traite UN EAN : ouvre le modal, cherche, ajoute si unique, sinon skip.
 * Retourne le statut a logger dans le rapport.
 */
async function processEan(
  page: Page,
  ean: string
): Promise<{ status: Status; note?: string; label?: string }> {
  // 1. Clique sur "Add products" / "Ajouter articles" pour ouvrir le modal.
  // Strategie multi-selecteur. La 1ere strategie cible directement l'attribut
  // ng-click "add_products" du backend Asten, qui est stable quelle que soit
  // la langue ou les changements futurs de libelle.
  const addProductsBtn = await findClickable(
    page,
    i18n.addProducts,
    'Add products',
    i18n.addProductsNgClick
  )
  await addProductsBtn.click()

  // 2. Attendre l'apparition du modal (5s max)
  const modal = getModal(page)
  await modal.waitFor({ state: 'visible', timeout: 5000 })

  // 3. Trouver le champ texte EAN dans le modal
  // Strategie principale : par label "EAN" (le plus stable)
  // Fallback : premier input texte du modal (si la structure HTML est differente)
  let eanInput: Locator
  const labelledInput = modal.getByLabel(/^EAN$/i)
  if (await labelledInput.count() > 0) {
    eanInput = labelledInput.first()
  } else {
    // Fallback : tous les inputs texte du modal, le premier en general
    eanInput = modal.locator('input[type="text"], input:not([type])').first()
  }

  await eanInput.fill('')
  await eanInput.fill(ean)

  // Petite pause pour laisser AngularJS digerer le ng-model update
  // (le bouton recherche n'est rendu dans le DOM que quand search_form.$valid
  // passe a true, donc apres l'update du modele)
  await sleep(400)

  // 4. Lancer la recherche en cliquant le bouton loupe.
  // SELECTEUR CHIRURGICAL : ng-click="search_filter()" avec parentheses vides
  // EXACTES (sinon on matche aussi les liens de pagination qui ont
  // ng-click="search_filter(page=p.page)" -> on cliquerait "page 1" et le
  // tableau resterait sur tous les produits sans filtrer par EAN).
  const searchBtn = modal.locator(`[ng-click*="${i18n.searchFilterNgClick}"]`).first()

  // Le bouton n'existe que quand le formulaire est valide. On attend qu'il
  // apparaisse (3s max) avant de cliquer.
  await searchBtn
    .waitFor({ state: 'visible', timeout: 3000 })
    .catch(async () => {
      // Fallback : tentative Entree au cas ou cette version reagirait
      await eanInput.press('Enter')
    })

  // Re-check apres l'attente : si le bouton est la, on clique
  if ((await searchBtn.count()) > 0 && (await searchBtn.isVisible().catch(() => false))) {
    await searchBtn.click()
  }

  // Attente plus longue (2.5s) pour le call API + render du tableau
  // Asten est parfois lent (on a vu des 502 dans les logs)
  await sleep(2500)

  // Diagnostic : dump le HTML de la modal lors du tout premier EAN.
  // Permet de voir la structure exacte (champs, boutons, table) si quelque
  // chose va mal et iterer sur les selecteurs sans deviner.
  if (!firstIterationDumped) {
    firstIterationDumped = true
    try {
      const fs = await import('node:fs')
      const modalHtml = await modal.innerHTML().catch(() => '<modal not found>')
      fs.writeFileSync(
        resolve('errors', `modal-first-iter-${Date.now()}.html`),
        modalHtml,
        'utf8'
      )
    } catch {
      // ignore
    }
  }

  // 5. Compter les resultats dans le tableau.
  // SELECTEUR PRECIS : on cible `<tr ng-repeat="item in model_items">` qui
  // est l'attribut Angular utilise SEULEMENT pour les vraies lignes de
  // produits. Un `tbody tr` generique compterait aussi les ~30 lignes
  // de filtres (`<tr ng-repeat="opt in search_options">`) du panneau de
  // recherche, ce qui faussait le total (88 ou 39 au lieu de 1).
  const resultRows = modal.locator('tr[ng-repeat="item in model_items"]')
  const count = await resultRows.count()

  // 5. Decision selon le nombre de resultats
  // Cas 1 : aucun resultat -> log not_found, ferme modal, continue
  if (count === 0) {
    await closeModal(page)
    return { status: 'not_found' }
  }

  // Cas 2 : plusieurs resultats -> skip pour verification manuelle
  if (count > 1) {
    await closeModal(page)
    return { status: 'multiple', note: `${count} resultats trouves` }
  }

  // Cas 3 : exactement 1 resultat -> on extrait le label produit puis on ajoute.
  // L'extraction du label se fait AVANT le clic sur "Ajouter toute la page"
  // car le modal va se fermer apres et l'element disparaitra du DOM.
  // Le label est dans `<a ng-bind="item.label_1">` de la ligne unique.
  const label = await modal
    .locator('a[ng-bind="item.label_1"]')
    .first()
    .textContent()
    .then((t) => t?.trim() || undefined)
    .catch(() => undefined)

  // CHIRURGICAL : on cible ng-click="select_all_items(...)" car le texte du
  // bouton est rendu dynamiquement par Angular Material i18n et est vide en
  // HTML statique - getByRole('button', {name}) ne le trouverait jamais.
  // Cliquer "Add all page" est equivalent a cocher la case + "Ajouter la
  // selection" quand il n'y a qu'1 ligne, mais en 1 clic au lieu de 2.
  const addAllPageBtn = await findClickable(
    modal,
    i18n.addAllPage,
    'Add all page',
    i18n.addAllPageNgClick
  )
  await addAllPageBtn.click()

  // Le modal devrait se fermer automatiquement apres l'ajout
  await modal.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {})

  return { status: 'success', label }
}

/**
 * Ferme le modal en simulant Escape (plus robuste que chercher un bouton "fermer"
 * qui n'existe peut-etre pas, ou dont le selecteur varie).
 */
async function closeModal(page: Page): Promise<void> {
  await page.keyboard.press('Escape')
  await sleep(400)
}

async function main(): Promise<void> {
  // Etape 1 : recuperer la liste d'EAN a traiter
  const inputPath = getInputPath()
  const allEans = parseEans(inputPath)

  if (allEans.length === 0) {
    console.error(chalk.red('X Aucun EAN a traiter dans le fichier'))
    process.exit(1)
  }

  // Etape 2 : mode reprise si un report existe deja
  let eansToProcess = allEans
  if (existsSync(resolve('report.csv'))) {
    const ans = await ask(
      chalk.yellow('? Un report.csv existe deja. [r]eprendre / [n]ouveau / [a]nnuler ? ')
    )
    if (ans === 'a' || ans === 'annuler') {
      console.log('Annule.')
      process.exit(0)
    }
    if (ans === 'r' || ans === 'reprendre') {
      const done = loadProcessedEans()
      eansToProcess = allEans.filter((e) => !done.has(e))
      console.log(
        chalk.cyan(
          `>> Reprise : ${done.size} deja traites, ${eansToProcess.length} restants`
        )
      )
    } else {
      // 'n' ou autre = on repart de zero
      initReport()
    }
  } else {
    initReport()
  }

  if (eansToProcess.length === 0) {
    console.log(chalk.green('OK Tous les EAN ont deja ete traites. Rien a faire.'))
    return
  }

  // Etape 3 : lancer le navigateur avec la session capturee.
  // PLAYWRIGHT_CHANNEL permet d'utiliser msedge ou chrome system installes
  // (mode portable / restreint sans droit d'install Chromium).
  const channel = process.env.PLAYWRIGHT_CHANNEL
  const browserName = channel ? `${channel} (system)` : 'Chromium'
  console.log(chalk.cyan(`> Lancement de ${browserName}...`))

  const browser = await chromium.launch({
    headless: false,
    ...(channel ? { channel } : {}),
  })
  const context = await browser.newContext({ storageState: AUTH_PATH })
  const page = await context.newPage()

  // Diagnostic : relayer dans le terminal les erreurs JS du navigateur,
  // mais SEULEMENT pendant le chargement initial (utile pour debugger une
  // page bloquee). On coupe le flag avant la boucle principale pour eviter
  // que les 502/404 flaky d'Asten viennent polluer le rendu propre.
  page.on('pageerror', (err) => {
    if (logBrowserNoise) console.error(chalk.gray(`[browser-error] ${err.message}`))
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error' && logBrowserNoise) {
      console.error(chalk.gray(`[browser-console] ${msg.text()}`))
    }
  })

  console.log(chalk.cyan(`> Navigation vers ${TARGET_URL}`))
  await page.goto(TARGET_URL)

  // Detection : si on est redirige vers le login, c'est que la session a expire
  await page.waitForLoadState('networkidle').catch(() => {})
  // Wait plus long pour laisser AngularJS bootstrapper completement
  // (les directives ng-click ne sont cablees qu'apres le digest cycle initial)
  await sleep(3000)

  console.log(chalk.gray(`  URL actuelle : ${page.url()}`))

  if (!page.url().includes('print_labels')) {
    console.error(chalk.red('X Session expiree (redirige vers login).'))
    console.error(chalk.gray('  Relance : pnpm auth'))
    await browser.close()
    process.exit(1)
  }

  // Confirmation : le bouton "Add products" doit etre trouvable.
  // Utilise la strategie ng-click + multi-selecteur (insensible a la langue).
  try {
    await findClickable(
      page,
      i18n.addProducts,
      'Add products',
      i18n.addProductsNgClick
    )
    console.log(chalk.green('OK Page chargee, bouton "Ajouter articles" trouve'))
  } catch (err) {
    console.error(chalk.red('X Bouton "Add products / Ajouter articles" introuvable apres 3s'))
    console.error(chalk.yellow('  -> Sauvegarde d\'un screenshot + HTML pour diagnostic...'))
    await dumpDebug(page, 'no-add-products-button')
    console.error(chalk.gray('  Verifie le screenshot dans errors/ pour voir l\'etat de la page.'))
    await browser.close()
    process.exit(1)
  }

  // Etape 4 : on coupe les logs verbeux du navigateur AVANT la boucle pour
  // un affichage propre, et on lance le traitement ligne-par-ligne.
  logBrowserNoise = false

  const total = eansToProcess.length
  const totalWidth = String(total).length // pour padder l'index ([  1/154])

  console.log()
  console.log(chalk.bold(`>> Traitement de ${total} EAN`))
  console.log(chalk.gray(`   Magasin : ${BASE_URL}`))
  console.log()

  const runStart = Date.now()
  let consecutiveErrors = 0
  let successCount = 0
  let notFoundCount = 0
  let multipleCount = 0
  let errorCount = 0

  for (let i = 0; i < total; i++) {
    const ean = eansToProcess[i]
    const eanStart = Date.now()

    let result: { status: Status; note?: string; label?: string }
    try {
      result = await processEan(page, ean)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      result = { status: 'error', note: msg.slice(0, 200) }

      // Screenshot pour diagnostiquer plus tard
      try {
        await page.screenshot({
          path: resolve('errors', `${ean}-${Date.now()}.png`),
        })
      } catch {
        // ignore les erreurs de screenshot
      }
    }

    // Sauvegarde dans le CSV au fil de l'eau (resiste a un Ctrl+C)
    appendRow({
      ean,
      status: result.status,
      label: result.label,
      timestamp: new Date().toISOString(),
      note: result.note,
    })

    // Affichage ligne unique par EAN, format aligne et colore
    const eanDuration = formatDuration(Date.now() - eanStart)
    const indexStr = chalk.gray(
      `[${String(i + 1).padStart(totalWidth)}/${total}]`
    )

    let line: string
    if (result.status === 'success') {
      successCount++
      const labelDisplay = result.label
        ? chalk.cyan(result.label)
        : chalk.cyan('(produit ajoute)')
      line = `${indexStr}  ${chalk.green('[OK]')}  ${ean}  ${labelDisplay}  ${chalk.gray(`(${eanDuration})`)}`
    } else if (result.status === 'not_found') {
      notFoundCount++
      line = `${indexStr}  ${chalk.yellow('[--]')}  ${ean}  ${chalk.yellow('introuvable dans le catalogue')}`
    } else if (result.status === 'multiple') {
      multipleCount++
      line = `${indexStr}  ${chalk.yellow('[xN]')}  ${ean}  ${chalk.yellow(`plusieurs resultats (${result.note ?? ''})`)}`
    } else {
      errorCount++
      line = `${indexStr}  ${chalk.red('[XX]')}  ${ean}  ${chalk.red(`erreur : ${result.note ?? 'inconnue'}`)}`
    }
    console.log(line)

    // Tracking des erreurs successives (alerte mais on continue, par choix utilisateur)
    if (result.status === 'error') {
      consecutiveErrors++
      if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
        console.log(
          chalk.red(
            `   !! ${consecutiveErrors} erreurs successives. Screenshots dans errors/. On continue.`
          )
        )
        consecutiveErrors = 0 // reset pour ne pas spammer
      }
    } else {
      consecutiveErrors = 0
    }

    // Throttle entre chaque EAN
    await sleep(THROTTLE_MS)
  }

  const totalDuration = formatDuration(Date.now() - runStart)

  // Etape 5 : generer le summary.md final
  const allRows = readAllRows()
  generateSummary(allRows)

  // Recap final propre
  console.log()
  console.log(chalk.bold(`>> Termine en ${totalDuration}`))
  console.log(chalk.green(`   [OK]  ${successCount} ajoutes`))
  if (notFoundCount > 0) {
    console.log(chalk.yellow(`   [--]  ${notFoundCount} non trouves`))
  }
  if (multipleCount > 0) {
    console.log(chalk.yellow(`   [xN]  ${multipleCount} resultats multiples (skip)`))
  }
  if (errorCount > 0) {
    console.log(chalk.red(`   [XX]  ${errorCount} erreurs (voir errors/)`))
  }
  console.log()

  // Etape 6 : ouvrir le rapport + notification + beep
  openFile(resolve('summary.md'))
  notify(
    'EAN Bulk Add - Termine',
    `${successCount}/${allRows.length} succes. Voir summary.md`
  )

  // Etape 7 : on laisse Chromium ouvert pour que l'utilisateur puisse
  // verifier la liste, ajuster manuellement, ou cliquer "Generer PDF".
  // Le script reste vivant tant que la fenetre est ouverte. Il se termine
  // proprement quand l'utilisateur ferme Chromium (event 'disconnected').
  console.log(
    chalk.cyan(
      'La fenetre Chromium reste ouverte. Tu peux verifier la liste, ajuster, ou'
    )
  )
  console.log(
    chalk.cyan(
      'cliquer "Generer PDF". Ferme la fenetre Chromium quand tu as fini.'
    )
  )
  console.log()

  await new Promise<void>((res) => {
    browser.on('disconnected', () => res())
  })

  console.log(chalk.gray('Fenetre Chromium fermee. Bye.'))
}

main().catch((err) => {
  console.error(chalk.red('Erreur fatale :'), err)
  process.exit(1)
})
