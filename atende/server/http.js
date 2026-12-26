import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { InputError } from '../public/domain.js'

const web = new URL('../public/', import.meta.url)
const assets = new Map()
for (const file of ['index.html', 'styles.css', 'app.js', 'domain.js', 'store.js', 'seed.js', 'icons.js', 'triage.js', 'logo.svg']) {
  const ext = file.split('.').at(-1)
  const type = { js: 'text/javascript', css: 'text/css', html: 'text/html', svg: 'image/svg+xml' }[ext]
  let body = readFileSync(new URL(file, web), 'utf8')
  if (ext === 'html') body = body.replace('data-mode="demo"', 'data-mode="api"')
  assets.set('/' + file, { type, body })
}
assets.set('/', assets.get('/index.html'))

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(data))
}

async function body(req) {
  const type = req.headers['content-type']?.split(';')[0].trim().toLowerCase()
  if (type !== 'application/json') throw new InputError('Use application/json.', 415)
  const chunks = []
  let length = 0
  for await (const chunk of req) {
    length += chunk.length
    if (length > 16_384) throw new InputError('Conteúdo muito longo.', 413)
    chunks.push(chunk)
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) }
  catch { throw new InputError('JSON inválido.', 400) }
}

export function createApp(db) {
  return createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Content-Security-Policy', "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'")
    try {
      const host = req.headers.host
      if (!/^(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(host) ||
          (req.headers.origin && req.headers.origin !== 'http://' + host)) {
        throw new InputError('Origem não permitida.', 403)
      }
      const { pathname } = new URL(req.url, 'http://' + host)
      const asset = assets.get(pathname)
      if (asset && (req.method === 'GET' || req.method === 'HEAD')) {
        res.writeHead(200, { 'Content-Type': asset.type + '; charset=utf-8' })
        return res.end(req.method === 'GET' ? asset.body : undefined)
      }
      if (pathname === '/api/health' && req.method === 'GET') return json(res, 200, { ok: true })
      const match = /^\/api\/tickets(?:\/([1-9]\d{0,12}))?$/.exec(pathname)
      if (!match) throw new InputError('Rota não encontrada.', 404)
      const id = Number(match[1])
      if (req.method === 'GET') return json(res, 200, id ? db.get(id) : db.list())
      if (req.method === 'POST' && !id) return json(res, 201, db.create(await body(req)))
      if (req.method === 'PATCH' && id) return json(res, 200, db.change(id, await body(req)))
      res.setHeader('Allow', id ? 'GET, PATCH' : 'GET, POST')
      throw new InputError('Método não permitido.', 405)
    } catch (error) {
      if (error instanceof InputError) return json(res, error.status, { error: error.message })
      console.error('Falha na API', error.code || error.name)
      json(res, 500, { error: 'Não foi possível concluir a operação.' })
    }
  })
}
