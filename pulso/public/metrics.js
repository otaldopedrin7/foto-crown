import { fit, randomSource } from './forest.js'

export const columns = ['minuto', 'p95_ms', 'erros_pct', 'cpu_pct']
export const baseline = 64

export function generate(scenario = 'api') {
  const rng = randomSource(511)
  const noise = () => rng() + rng() + rng() - 1.5
  const rows = []
  for (let minute = 0; minute < 184; minute++) {
    const load = Math.sin(minute / 6) * 0.4 + Math.cos(minute / 3) * 0.25 + noise() * 0.63
    const spike = minute >= 64 ? Math.max(0, 1 - Math.abs(minute - 102) / 7,
      1.25 - Math.abs(minute - 152) / 9) : 0
    const api = scenario === 'api' ? spike : 0
    const cpu = scenario === 'cpu' ? spike : 0
    const latency = 184 + 38 * load + noise() * 35 + api * 420 + cpu * 98
    const errors = Math.max(0, 0.38 + 0.13 * load + 0.19 * noise() + api * 4.2 + cpu * 0.8)
    const usage = Math.min(100, 46 + 9 * load + noise() * 8 + api * 18 + cpu * 50)
    rows.push([minute, Math.round(latency), Number(errors.toFixed(2)), Number(usage.toFixed(1))])
  }
  return rows
}

export function parseCSV(text) {
  if (text.length > 1_000_000) throw new Error('O limite de importação é 1 MB.')
  const [header, ...lines] = text.replace(/^\uFEFF/, '').trim().split(/\r?\n/)
  if (header.trim() !== columns.join(',')) throw new Error('Cabeçalho esperado: ' + columns.join(','))
  if (lines.length < baseline + 2 || lines.length > 5000) throw new Error('Envie entre 66 e 5.000 amostras.')
  let last = -1
  return lines.map((line, i) => {
    const fields = line.split(',').map(s => s.trim())
    const row = fields.map(Number)
    if (fields.length !== 4 || fields.some(s => !/^\d+(\.\d+)?$/.test(s)) ||
      !row.every(Number.isFinite) || !Number.isSafeInteger(row[0]) || row[0] <= last ||
      row[1] > 86_400_000 || row[2] > 100 || row[3] > 100) {
      throw new Error('Revise o minuto e as métricas na linha ' + (i + 2) + '.')
    }
    last = row[0]
    return row
  })
}

export function scoreSeries(rows) {
  if (rows.length <= baseline) throw new Error('Amostras insuficientes.')
  const reference = rows.slice(0, baseline).map(row => row.slice(1))
  const score = fit(reference)
  return rows.slice(baseline).map(row => ({ row, score: score(row.slice(1)) }))
}

export function incidents(points, threshold) {
  if (!Number.isFinite(threshold) || threshold <= 0 || threshold >= 1) throw new Error('Limiar inválido.')
  const events = []
  points.forEach((point, index) => {
    if (point.score < threshold) return
    const prev = events.at(-1)
    if (prev && prev.end + 1 === index && point.row[0] === points[prev.end].row[0] + 1) {
      prev.end = index
      if (point.score > points[prev.peak].score) prev.peak = index
    } else {
      events.push({ start: index, end: index, peak: index })
    }
  })
  return events
}

export function report(points, threshold) {
  return [columns.join(',') + ',score,anomalia', ...points.map(p =>
    [...p.row, p.score.toFixed(6), Number(p.score >= threshold)].join(','))].join('\n') + '\n'
}
