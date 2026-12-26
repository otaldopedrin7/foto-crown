import test from 'node:test'
import assert from 'node:assert/strict'
import { seed } from '../public/seed.js'
import { selectTickets, trends, updateTicket } from '../public/domain.js'
import { suggest } from '../public/triage.js'

const now = Date.now()
const rows = seed(now)
const patch = { version: 1, actor: 'ana' }

test('busca sem acentos, por serviço e identificador', () => {
  assert.equal(selectTickets(rows, { query: 'SESSAO' })[0].id, 1046)
  assert.equal(selectTickets(rows, { query: 'auth-gateway' })[0].id, 1048)
  assert.equal(selectTickets(rows, { query: '#1047' })[0].service, 'deploy-runner')
})
test('combina filtros e ordena sem alterar os originais', () => {
  const queue = selectTickets(rows, { scope: 'free', status: 'open', sort: 'priority' })
  assert.ok(queue.length > 1 && queue.every(t => t.assignee === 'none'))
  assert.equal(queue[0].priority, 'high')
  assert.equal(rows[0].id, 1048)
})
test('último ponto do gráfico confere com o status atual', () => {
  for (const [key, series] of Object.entries(trends(rows, now))) {
    assert.equal(series.length, 7)
    assert.equal(series.at(-1), rows.filter(t => t.status === key).length)
  }
})
test('resolução e reabertura preservam o histórico', () => {
  const solved = updateTicket(rows[0], { ...patch, status: 'solved', note: 'Concluído' })
  const reopened = updateTicket(solved, { ...patch, version: 2, status: 'open' })
  assert.deepEqual(reopened.events.map(e => e.changes.status), ['open', 'solved', 'open'])
  assert.equal(reopened.events[1].note, 'Concluído')
  assert.equal(rows[0].version, 1)
})
test('rejeita alterações vazias, desconhecidas ou com versão antiga', () => {
  for (const data of [{}, { priority: 'toString' }, { version: 0 }, { id: 2 }, { note: ' '.repeat(3) }]) {
    assert.throws(() => updateTicket(rows[0], { ...patch, ...data }))
  }
})
test('triagem sugere roteiro para incidentes conhecidos', () => {
  const cases = ['sessão de login', 'latência e timeout 502', 'banco postgres', 'pipeline de deploy', 'botão do navegador']
  assert.deepEqual(cases.map(s => suggest(s)?.category), ['Identidade','Infraestrutura','Dados','Entrega contínua','Aplicação web'])
})
test('triagem se abstém quando falta vocabulário relevante', () => {
  assert.equal(suggest('Preciso de uma orientação'), null)
})
