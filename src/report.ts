/**
 * Gestion du rapport CSV + resume Markdown.
 *
 * Le report.csv est ecrit ligne par ligne au fur et a mesure (append),
 * ce qui permet :
 *   - de resister a un Ctrl+C / crash sans perdre le travail deja fait
 *   - de relancer avec mode reprise pour skipper les EAN deja "success"
 *
 * Le summary.md est genere une seule fois a la fin du run (synthese visuelle).
 */

import { writeFileSync, appendFileSync, readFileSync, existsSync } from 'node:fs'
import { stringify } from 'csv-stringify/sync'
import { resolve } from 'node:path'

export type Status = 'success' | 'not_found' | 'multiple' | 'error'

export interface ReportRow {
  ean: string
  status: Status
  /** Nom de l'article tel qu'affiche dans Asten (ex: "MFP PETIT POIS"). Optionnel. */
  label?: string
  timestamp: string
  note?: string
}

const CSV_PATH = resolve('report.csv')
const MD_PATH = resolve('summary.md')

/**
 * Initialise un nouveau report.csv (ecrase l'ancien si present).
 * Ecrit uniquement la ligne d'en-tete.
 */
export function initReport(): void {
  const headers = stringify([['ean', 'status', 'label', 'timestamp', 'note']])
  writeFileSync(CSV_PATH, headers, 'utf8')
}

/**
 * Lit le report.csv existant et retourne l'ensemble des EAN deja
 * traites avec succes. Utilise pour le mode reprise : on saute ces EAN.
 */
export function loadProcessedEans(): Set<string> {
  if (!existsSync(CSV_PATH)) return new Set()

  const content = readFileSync(CSV_PATH, 'utf8')
  const lines = content.split(/\r?\n/).slice(1) // skip header
  const successful = new Set<string>()

  for (const line of lines) {
    if (!line.trim()) continue
    const [ean, status] = line
      .split(',')
      .map((cell) => cell.trim().replace(/^"|"$/g, ''))
    if (ean && status === 'success') successful.add(ean)
  }

  return successful
}

/**
 * Append une ligne au CSV. Survit a une interruption (chaque ligne est flushed).
 * Ordre des colonnes : ean, status, label, timestamp, note.
 */
export function appendRow(row: ReportRow): void {
  const csv = stringify([
    [row.ean, row.status, row.label ?? '', row.timestamp, row.note ?? ''],
  ])
  appendFileSync(CSV_PATH, csv, 'utf8')
}

/**
 * Genere un summary.md humainement lisible avec les stats globales
 * et les listes des EAN non trouves / multiples / en erreur.
 */
export function generateSummary(rows: ReportRow[]): void {
  const total = rows.length
  const success = rows.filter((r) => r.status === 'success').length
  const notFound = rows.filter((r) => r.status === 'not_found').length
  const multiple = rows.filter((r) => r.status === 'multiple').length
  const errors = rows.filter((r) => r.status === 'error').length
  // Eviter division par zero dans les pourcentages
  const pct = total > 0 ? ((success / total) * 100).toFixed(1) : '0.0'

  // Helper qui formate une ligne par EAN avec son label si dispo
  const list = (status: Status) => {
    const filtered = rows.filter((r) => r.status === status)
    if (filtered.length === 0) return '_Aucun_'
    return filtered
      .map((r) => {
        const label = r.label ? ` — **${r.label}**` : ''
        const note = r.note ? ` _(${r.note})_` : ''
        return `- \`${r.ean}\`${label}${note}`
      })
      .join('\n')
  }

  // Liste les succes avec leur label produit (utile pour verifier ce qui a ete ajoute)
  const listSuccess = () => {
    const filtered = rows.filter((r) => r.status === 'success')
    if (filtered.length === 0) return '_Aucun_'
    return filtered
      .map((r) => `- \`${r.ean}\`${r.label ? ` — **${r.label}**` : ''}`)
      .join('\n')
  }

  const md = `# Rapport d'ajout d'articles — ${new Date().toLocaleString('fr-FR')}

## Statistiques globales

- **Total traite** : ${total}
- **Succes** : ${success} (${pct}%)
- **Non trouves** : ${notFound}
- **Resultats multiples (skip)** : ${multiple}
- **Erreurs** : ${errors}

## Articles ajoutes avec succes

${listSuccess()}

## EAN non trouves

${list('not_found')}

## EAN avec resultats multiples

${list('multiple')}

## EAN en erreur

${list('error')}

---
_Detail complet dans [report.csv](./report.csv). Screenshots des erreurs dans \`errors/\`._
`

  writeFileSync(MD_PATH, md, 'utf8')
}

/**
 * Lit toutes les lignes du report.csv en objets structures.
 * Utilise en fin de run pour generer le summary.md.
 * Ordre attendu : ean, status, label, timestamp, note.
 */
export function readAllRows(): ReportRow[] {
  if (!existsSync(CSV_PATH)) return []
  const content = readFileSync(CSV_PATH, 'utf8')
  const lines = content
    .split(/\r?\n/)
    .slice(1)
    .filter((l) => l.trim())

  return lines.map((line) => {
    const cells = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''))
    return {
      ean: cells[0] ?? '',
      status: (cells[1] ?? 'error') as Status,
      label: cells[2] || undefined,
      timestamp: cells[3] ?? '',
      note: cells[4] || undefined,
    }
  })
}
