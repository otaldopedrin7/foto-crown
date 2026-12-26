// O navegador e a API usam as mesmas regras. A API sempre valida de novo.
export const statuses = {
  open: 'Aberto', working: 'Em atendimento', waiting: 'Aguardando', solved: 'Resolvido'
}
export const priorities = { urgent: 'Urgente', high: 'Alta', normal: 'Normal', low: 'Baixa' }
export const channels = { monitor: 'Monitoramento', build: 'Pipeline de CI', team: 'Equipe interna' }
export const agents = { ana: 'Ana Lima', bruno: 'Bruno Silva', clara: 'Clara Reis', diego: 'Diego Alves' }
export const assignees = { none: 'Sem responsável', ...agents }

export class InputError extends Error {
  constructor(message, status = 422) {
    super(message)
    this.status = status
  }
}

function fields(input, allowed) {
  if (!input || typeof input !== 'object' || Array.isArray(input)
      || Object.keys(input).some(key => !allowed.includes(key))) {
    throw new InputError('Revise os campos enviados.')
  }
}

function value(key, options, label) {
  if (typeof key !== 'string' || !Object.hasOwn(options, key)) {
    throw new InputError('Selecione uma opção válida para ' + label + '.')
  }
  return key
}

function text(raw, label, max, min = 1) {
  if (typeof raw !== 'string') throw new InputError('Preencha o campo ' + label + '.')
  const clean = raw.trim()
  if (clean.length < min || clean.length > max || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(clean)) {
    throw new InputError(label + ' deve ter entre ' + min + ' e ' + max + ' caracteres válidos.')
  }
  return clean
}

export function createTicket(input, id, now = Date.now()) {
  fields(input, ['subject', 'service', 'description', 'actor', 'priority', 'assignee', 'channel'])
  const actor = value(input.actor, agents, 'atendente')
  const assignee = value(input.assignee ?? 'none', assignees, 'responsável')
  const priority = value(input.priority, priorities, 'prioridade')
  return {
    id, version: 1, status: 'open', priority, assignee,
    subject: text(input.subject, 'Assunto', 100, 3),
    service: text(input.service, 'Serviço afetado', 70, 2),
    description: text(input.description, 'Descrição', 2000, 3),
    channel: value(input.channel, channels, 'origem'),
    createdAt: now, updatedAt: now,
    events: [{ version: 1, actor, at: now, changes: { status: 'open', priority, assignee }, note: '' }]
  }
}

export function updateTicket(ticket, input, now = Date.now()) {
  if (!ticket) throw new InputError('Chamado não encontrado.', 404)
  fields(input, ['actor', 'version', 'priority', 'assignee', 'status', 'note'])
  const actor = value(input.actor, agents, 'atendente')
  if (!Number.isSafeInteger(input.version)) throw new InputError('Informe a versão do chamado.')
  if (input.version !== ticket.version) {
    throw new InputError('Outra pessoa atualizou o chamado. Recarregue o histórico antes de salvar.', 409)
  }
  const changes = {}
  for (const [field, options] of Object.entries({ status: statuses, priority: priorities, assignee: assignees })) {
    if (Object.hasOwn(input, field) && input[field] !== ticket[field]) {
      changes[field] = value(input[field], options, field)
    }
  }
  const note = text(input.note ?? '', 'Nota', 1500, 0)
  if (!note && !Object.keys(changes).length) throw new InputError('Altere um campo ou inclua uma nota.')
  const version = ticket.version + 1
  const at = Math.max(now, ticket.updatedAt)
  const event = { version, actor, at, changes, note }
  return { ...ticket, ...changes, version, updatedAt: at, events: [...ticket.events, event] }
}

export function describe(event) {
  const { status, priority, assignee } = event.changes
  if (event.version === 1) {
    const who = assignee === 'none' ? '' : ' · Responsável inicial: ' + agents[assignee]
    return 'Abriu o chamado com prioridade ' + priorities[priority].toLowerCase() + who
  }
  const parts = []
  if (status) parts.push(status === 'solved' ? 'Resolveu o chamado' :
    status === 'open' ? 'Reabriu o chamado' : 'Status alterado para ' + statuses[status])
  if (priority) parts.push('Prioridade alterada para ' + priorities[priority])
  if (assignee) parts.push(assignee === 'none' ? 'Removeu o responsável' : 'Atribuiu a ' + agents[assignee])
  return parts.join(' · ') || 'Adicionou uma nota interna'
}

function normalize(raw) {
  return raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
}

export function selectTickets(tickets, filters = {}) {
  const { query = '', scope = 'all', actor, status, priority, channel, sort = 'recent' } = filters
  const term = normalize(query).replace(/^#/, '')
  const ranks = Object.keys(priorities)
  const recent = (a, b) => b.updatedAt - a.updatedAt || b.id - a.id
  const match = tickets.filter(t => {
    if (scope === 'mine' && t.assignee !== actor) return false
    if (scope === 'free' && t.assignee !== 'none') return false
    if (scope === 'active' && t.status === 'solved') return false
    if (status && t.status !== status) return false
    if (priority && t.priority !== priority) return false
    if (channel && t.channel !== channel) return false
    return normalize([t.id, t.subject, t.service].join(' ')).includes(term)
  })
  return match.sort((a, b) => {
    if (sort === 'priority') return ranks.indexOf(a.priority) - ranks.indexOf(b.priority) || recent(a, b)
    if (sort === 'oldest') return a.createdAt - b.createdAt || a.id - b.id
    return recent(a, b)
  })
}

// Estado de cada chamado no fim de cada dia local. O último ponto vale para agora.
export function trends(tickets, now = Date.now()) {
  const series = Object.fromEntries(Object.keys(statuses).map(key => [key, []]))
  for (let day = 6; day >= 0; day--) {
    const end = new Date(now)
    end.setDate(end.getDate() - day)
    end.setHours(23, 59, 59, 999)
    const cutoff = Math.min(now, end.getTime())
    for (const values of Object.values(series)) values.push(0)
    for (const ticket of tickets) {
      const entry = ticket.events.findLast(event => event.at <= cutoff && event.changes.status)
      if (entry) series[entry.changes.status][6 - day]++
    }
  }
  return series
}
