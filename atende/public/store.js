import { createTicket, updateTicket } from './domain.js'
import { seed } from './seed.js'

const demoKey = 'atende.demo.v2'

function demoStore() {
  let tickets
  let persistent = true
  try {
    tickets = JSON.parse(sessionStorage.getItem(demoKey))
  } catch { persistent = false }

  function save(next) {
    tickets = next
    try { sessionStorage.setItem(demoKey, JSON.stringify(tickets)) }
    catch { persistent = false }
  }
  if (!Array.isArray(tickets) || !tickets.length) save(seed())
  return {
    get volatile() { return !persistent },
    async list() { return structuredClone(tickets) },
    async create(input) {
      const nextId = tickets.reduce((next, { id }) => Math.max(next, id + 1), 1)
      const ticket = createTicket(input, nextId)
      save([ticket, ...tickets])
      return ticket
    },
    async change(id, patch) {
      const ticket = updateTicket(tickets.find(item => item.id === id), patch)
      save(tickets.map(item => item.id === id ? ticket : item))
      return ticket
    },
    reset() { save(seed()) }
  }
}

async function request(path, method = 'GET', input) {
  const res = await fetch('/api/tickets' + path, {
    method, credentials: 'same-origin',
    headers: input ? { 'Content-Type': 'application/json' } : {},
    body: input ? JSON.stringify(input) : undefined
  })
  const payload = await res.json()
  if (!res.ok) {
    const error = new Error(payload.error || 'Não foi possível salvar o chamado.')
    error.status = res.status
    throw error
  }
  return payload
}

export const isDemo = document.documentElement.dataset.mode === 'demo'
export const store = isDemo ? demoStore() : {
  list: () => request(''),
  create: input => request('', 'POST', input),
  change: (id, patch) => request('/' + id, 'PATCH', patch)
}
