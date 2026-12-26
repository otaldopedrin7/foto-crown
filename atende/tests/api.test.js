import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase } from '../server/database.js'
import { createApp } from '../server/http.js'

const sample = {
  actor: 'ana', subject: 'Erro no deploy', service: 'Equipe A', channel: 'team',
  priority: 'urgent', description: 'A imagem do pipeline não foi publicada.'
}

async function fixture(t) {
  const db = openDatabase(':memory:', { populate: false })
  const server = createApp(db).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.close(); db.close() })
  const url = 'http://127.0.0.1:' + server.address().port
  const send = (method, path, value, headers = {}) => fetch(url + path, {
    method, headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(value)
  })
  return { db, send }
}

test('API escreve evento junto com a alteração e recusa a segunda gravação simultânea', async t => {
  const { db, send } = await fixture(t)
  const creation = await send('POST', '/api/tickets', sample)
  assert.equal(creation.status, 201)
  const ticket = await creation.json()
  const path = '/api/tickets/' + ticket.id
  const responses = await Promise.all(['bruno', 'diego'].map(actor =>
    send('PATCH', path, { actor, version: 1, assignee: actor, note: 'Em análise' })))
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 409])
  const saved = await (await send('GET', path)).json()
  assert.equal(saved.events.length, 2)
  assert.equal(saved.events[1].actor, saved.assignee)
  assert.deepEqual(saved, db.list()[0])
})
test('erro de versão ou de validação não cria evento parcial', async t => {
  const { db, send } = await fixture(t)
  const row = db.create(sample)
  const bad = await send('PATCH', '/api/tickets/1', { actor: 'ana', version: 1, status: 'não existe' })
  assert.equal(bad.status, 422)
  assert.deepEqual(db.get(row.id), row)
})
test('API limita origens, tipos, tamanho e métodos', async t => {
  const { send } = await fixture(t)
  const path = '/api/tickets'
  assert.equal((await send('POST', path, sample, { Origin: 'https://example.org' })).status, 403)
  assert.equal((await send('POST', path, sample, { 'Content-Type': 'text/plain' })).status, 415)
  assert.equal((await send('POST', path, 'a'.repeat(17000))).status, 413)
  assert.equal((await send('DELETE', path + '/1')).status, 405)
  assert.equal((await send('GET', path + '/1')).status, 404)
})
test('API serve interface no modo SQLite e bloqueia arquivos internos', async t => {
  const { send } = await fixture(t)
  assert.match(await (await send('GET', '/')).text(), /data-mode="api"/)
  for (const file of ['app.js','styles.css','logo.svg','store.js','domain.js','triage.js','seed.js','icons.js']) {
    assert.equal((await send('GET', '/' + file)).status, 200)
  }
  assert.equal((await send('GET', '/server/index.js')).status, 404)
})
test('reinício lê os dados persistidos e não duplica os exemplos', t => {
  const dir = mkdtempSync(join(tmpdir(), 'atende-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'test.sqlite')
  const db = openDatabase(file)
  const original = db.create(sample)
  const count = db.list().length
  db.close()
  const reopened = openDatabase(file)
  assert.equal(reopened.list().length, count)
  assert.deepEqual(reopened.get(original.id), original)
  reopened.close()
})
