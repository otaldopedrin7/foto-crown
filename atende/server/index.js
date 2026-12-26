import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { openDatabase } from './database.js'
import { createApp } from './http.js'

const dir = new URL('../data/', import.meta.url)
mkdirSync(dir, { recursive: true })
const db = openDatabase(fileURLToPath(new URL('atende.sqlite', dir)))
const server = createApp(db)
const port = Number(process.env.PORT || 3000)
server.listen(port, '127.0.0.1', () => {
  console.log('Atende disponível em http://127.0.0.1:' + server.address().port)
})
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close(() => db.close()))
}
