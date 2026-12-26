#!/usr/bin/env node
import { readFileSync, statSync } from 'node:fs'
import { generate, incidents, parseCSV, report, scoreSeries } from './public/metrics.js'

const [source, raw = '0.65', format = '--json'] = process.argv.slice(2)
try {
  if (!source || !['--csv', '--json'].includes(format)) {
    throw new Error('Uso: node cli.js <arquivo.csv|--demo> [0.65] [--csv|--json]')
  }
  if (source !== '--demo' && statSync(source).size > 1_000_000) throw new Error('Arquivo maior que 1 MB.')
  const rows = source === '--demo' ? generate() : parseCSV(readFileSync(source, 'utf8'))
  const points = scoreSeries(rows)
  const threshold = Number(raw)
  const windows = incidents(points, threshold).map(({ start, end, peak }) => ({
    start: points[start].row[0], end: points[end].row[0], maxScore: points[peak].score
  }))
  if (format === '--csv') process.stdout.write(report(points, threshold))
  else console.log(JSON.stringify({ threshold, samples: points.length, windows }, null, 2))
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
