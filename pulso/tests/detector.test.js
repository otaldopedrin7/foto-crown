import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { fit, correction } from '../public/forest.js'
import { columns, generate, incidents, parseCSV, report, scoreSeries } from '../public/metrics.js'

const series = generate()
const csv = [columns, ...series].join('\n')
const scored = scoreSeries(series)
test('amostra constante recebe pontuação neutra', () => {
  assert.equal(correction(2), 1)
  assert.ok(Math.abs(fit([[1], [1], [1]])([1]) - 0.5) < 1e-9)
})
test('mesma semente produz os mesmos scores', () => {
  assert.deepEqual(scoreSeries(series), scored)
  assert.equal(scored[0].row[0], 64)
})
test('referência de treino não usa as observações futuras', () => {
  const changed = generate()
  changed.at(-1)[1] = 90_000
  assert.deepEqual(scoreSeries(changed).slice(0, -1), scored.slice(0, -1))
})
test('sinal de controle e duas regiões de instabilidade artificial', () => {
  assert.deepEqual(incidents(scoreSeries(generate('normal')), .65), [])
  for (const target of [102, 152]) {
    assert.ok(scored.some(p => Math.abs(p.row[0] - target) < 4 && p.score > .65))
  }
})
test('não une observações separadas por um minuto ausente', () => {
  const input = [1, 2, 4].map(i => ({ row: [i], score: .7 }))
  assert.equal(incidents(input, .65).length, 2)
})
test('rejeita linhas repetidas, percentuais impossíveis e valores textuais', () => {
  assert.deepEqual(parseCSV(csv), series)
  for (const line of ['183,120,3,8', '186,1,101,5', '186,1,8,=SUM(1)']) {
    assert.throws(() => parseCSV(csv + '\n' + line))
  }
  assert.throws(() => fit([[1, 2], [3]]))
  assert.throws(() => incidents([], NaN))
})
test('exportação contém somente as observações fora da referência', () => {
  assert.equal(report(scored, .65).trim().split('\n').length, 121)
})
test('CLI e browser usam a mesma regra de detecção', () => {
  const json = execFileSync(process.execPath, ['cli.js', 'public/exemplo.csv', '0.65'])
  assert.equal(JSON.parse(json).windows.length, incidents(scored, .65).length)
})
