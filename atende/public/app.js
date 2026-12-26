import { suggest } from './triage.js'
import { agents, assignees, priorities, channels, statuses, describe, selectTickets, trends } from './domain.js'
import { isDemo, store } from './store.js'
import { icon } from './icons.js'

const $ = selector => document.querySelector(selector)
const dialog = $('#dialog')
const compact = matchMedia('(max-width: 900px)')
const pageSize = 7
const orders = { recent: 'Mais recentes', priority: 'Prioridade', oldest: 'Mais antigos' }
const labels = { open: 'Abertos', working: 'Em atendimento', waiting: 'Aguardando', solved: 'Resolvidos' }
const scopes = { all: 'Fila geral', mine: 'Meus chamados', free: 'Sem responsável' }
const titles = { ...scopes, all: 'Fila de incidentes' }
const initial = { scope: 'all', query: '', priority: '', channel: '', status: '', sort: 'recent', page: 1 }
const view = { ...initial, actor: 'ana' }
let tickets = []
let toastTimer
let activeTicket
let loaded = false

// Escapa todos os dados livres antes de interpolar no HTML.
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const esc = value => String(value).replace(/[&<>"']/g, char => entities[char])
const tone = id => Math.abs(id - 1048) % 7
const byId = id => tickets.find(item => item.id === Number(id))
const fullTime = value => new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

function since(value) {
  const min = Math.floor((Date.now() - value) / 60000)
  if (min < 1) return 'agora'
  if (min < 60) return 'há ' + min + ' min'
  if (min < 1440) return 'há ' + Math.floor(min / 60) + ' h'
  const days = Math.floor(min / 1440)
  return 'há ' + days + (days === 1 ? ' dia' : ' dias')
}

function avatar(name, tone = 0) {
  const words = name.split(/[.\s-]+/).filter(Boolean)
  if (!words.length) words.push('?')
  const initials = (words[0][0] || '') + (words.length > 1 ? words.at(-1)[0] : '')
  return `<span class="avatar tone-${tone}" aria-hidden="true">${esc(initials.toUpperCase())}</span>`
}
function staff(key) {
  if (key === 'none') return '<span class="unassigned">' + icon('user', 15) + '</span>'
  return avatar(agents[key], Object.keys(agents).indexOf(key) + 1)
}
function badge(status) {
  return `<span class="badge ${status}">${statuses[status]}</span>`
}
function priorityIcon(priority) {
  if (priority === 'urgent') return icon('urgent', 18)
  return '<span class="bars" aria-hidden="true"><i></i><i></i><i></i></span>'
}
function notify(msg) {
  const toast = $('#toast')
  toast.textContent = msg
  toast.hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toast.hidden = true }, 3300)
}

function navItem(action, key, label, selected, count, pictogram) {
  return `<button type="button" data-action="${action}" data-value="${key}" class="nav-link ${selected ? 'selected' : ''}" aria-pressed="${selected}">
    ${icon(pictogram)}${label}<span class="count">${count}</span></button>`
}
function sidebar() {
  const list = Object.entries(scopes).map(([key, label]) =>
    navItem('scope', key, label, !view.channel && view.scope === key,
      selectTickets(tickets, { actor: view.actor, scope: key }).length,
      { all: 'inbox', mine: 'user', free: 'free' }[key])).join('')
  const channelList = Object.entries(channels).map(([key, label]) =>
    navItem('channel', key, label, key === view.channel,
      tickets.filter(t => t.channel === key).length, key)).join('')
  $('#navigation').innerHTML = `<h2>Operação</h2>${list}<h2>Origens</h2>${channelList}`
  $('#agent').innerHTML = staff(view.actor) + '<span><strong>' + agents[view.actor] +
    '</strong><small>Atendente</small></span>' + icon('switch', 17)
  $('#title').textContent = view.channel ? channels[view.channel] : titles[view.scope]
  $('#crumb').textContent = view.channel ? 'Origens' : 'Visão geral'
}

function spark(values, key) {
  const lo = Math.min(...values)
  const span = Math.max(...values) - lo
  const points = values.map((v, i) => [2 + i * 14, span ? 28 - 23 * ((v - lo) / span) : 17])
  let path = 'M' + points[0].join(' ')
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i]
    path += ` C${x - 7} ${points[i - 1][1]},${x - 7} ${y},${x} ${y}`
  }
  return `<svg class="spark" viewBox="0 0 88 36" aria-hidden="true">
    <defs><linearGradient id="fade-${key}" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0%" stop-color="currentColor" stop-opacity=".20"/><stop offset="100%" stop-color="currentColor" stop-opacity="0"/>
    </linearGradient></defs>
    <path d="${path} V36 H2 Z" fill="url(#fade-${key})"/>
    <path d="${path}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
  </svg>`
}

function metrics() {
  const series = trends(selectTickets(tickets, { scope: view.scope, actor: view.actor, channel: view.channel }))
  $('#metrics').innerHTML = Object.entries(labels).map(([key, label]) => {
    const count = series[key].at(-1)
    const tooltip = 'Últimos 7 dias, do mais antigo até hoje: ' + series[key].join(', ')
    return `<button type="button" data-action="metric" data-value="${key}" class="stat ${key}"
      aria-pressed="${view.status === key}" title="${tooltip}">
      <span class="stat-label"><span class="stat-icon">${icon(key, 17)}</span>${label}</span>
      <span class="total">${count}</span>${spark(series[key], key)}</button>`
  }).join('')
}

function ticketRow(t) {
  const { id, priority, status, assignee, channel } = t
  return `<tr data-ticket="${id}">
    <td class="subject"><div class="subject-inner">${avatar(t.service, tone(id))}
      <div class="subject-copy"><button type="button" data-action="detail" data-value="${id}" title="${esc(t.subject)}">${esc(t.subject)}</button>
      <div class="meta"><span>#${id}</span><span class="separator">·</span><span class="service">${esc(t.service)}</span>
      <span class="separator">·</span><span class="channel" title="${channels[channel]}" aria-label="${channels[channel]}">${icon(channel, 14)}</span></div></div>
    </div></td>
    <td class="state">${badge(status)}</td>
    <td class="priority"><span class="level ${priority}">${priorityIcon(priority)}${priorities[priority]}</span></td>
    <td class="assigned"><span class="person ${assignee === 'none' ? 'none' : ''}">${staff(assignee)}<span>${assignees[assignee]}</span></span></td>
    <td class="updated"><time title="${fullTime(t.updatedAt)}" datetime="${new Date(t.updatedAt).toISOString()}">${since(t.updatedAt)}</time>${icon('right', 16)}</td>
  </tr>`
}

function table() {
  const matches = selectTickets(tickets, view)
  const total = matches.length
  const pages = Math.ceil(total / pageSize) || 1
  view.page = Math.min(pages, Math.max(view.page, 1))
  const from = (view.page - 1) * pageSize
  const slice = matches.slice(from, from + pageSize)
  const rows = $('#rows')
  rows.setAttribute('aria-busy', 'false')
  rows.innerHTML = total ? `<table aria-label="Chamados da fila">
    <thead><tr><th>Chamado</th><th>Status</th><th>Prioridade</th><th>Responsável</th><th>Atualização</th></tr></thead>
    <tbody>${slice.map(ticketRow).join('')}</tbody></table>` :
    `<div class="empty">${icon('search', 28)}<strong>Nenhum chamado encontrado</strong>
    <span>Tente outro termo ou remova os filtros.</span><button class="secondary" data-action="clear">Limpar filtros</button></div>`
  $('#pagination').innerHTML = total ? `<span>${from + 1}–${from + slice.length} de ${total} chamados</span>
    <div><button class="page" aria-label="Página anterior" data-action="page" data-value="-1" ${view.page === 1 ? 'disabled' : ''}>${icon('left', 15)}</button>
    <span>${view.page} de ${pages}</span><button class="page" aria-label="Próxima página" data-action="page" data-value="1" ${view.page === pages ? 'disabled' : ''}>${icon('right', 15)}</button></div>` : ''
  $('#pagination').hidden = !total
  const chips = Object.entries({ status: statuses, priority: priorities }).filter(([k]) => view[k])
  $('#chips').hidden = !chips.length
  $('#chips').innerHTML = chips.map(([key, choices]) => `<button data-action="remove" data-value="${key}">${choices[view[key]]}${icon('close', 14)}</button>`).join('')
  $('#filter-count').hidden = !chips.length
  $('#filter-count').textContent = String(chips.length)
  $('#sort-label').textContent = orders[view.sort]
  $('#sort-options').innerHTML = Object.entries(orders).map(([key, name]) =>
    `<button data-action="order" data-value="${key}">${name}${key === view.sort ? icon('check', 16) : ''}</button>`).join('')
}
function render() {
  sidebar()
  metrics()
  table()
}
function resetView(options = {}) {
  Object.assign(view, initial, options)
  $('#search').value = ''
  render()
}
function menu(open) {
  document.body.classList.toggle('menu-open', compact.matches && open)
  document.body.classList.toggle('collapsed', !compact.matches && !open)
  $('.shade').hidden = !compact.matches || !open
  $('#menu').setAttribute('aria-expanded', String(open))
  $('#sidebar').inert = !open
  $('.main').inert = compact.matches && open
  if (compact.matches && open) $('.sidebar button').focus()
}
function sortMenu(show) {
  $('#sort-options').hidden = !show
  $('#sort').setAttribute('aria-expanded', String(show))
}

function panel(title, body, drawer = false) {
  if (compact.matches) menu(false)
  dialog.className = drawer ? 'drawer' : ''
  dialog.innerHTML = `<div class="dialog-head"><h2 id="dialog-title">${title}</h2>
    <button class="icon-btn" type="button" data-action="close" aria-label="Fechar">${icon('close', 21)}</button></div>${body}`
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}
function select(field, label, options, current) {
  const choices = Object.entries(options).map(([key, text]) =>
    `<option value="${key}" ${key === current ? 'selected' : ''}>${text}</option>`).join('')
  return `<label>${label}<span class="select"><select name="${field}">${choices}</select>${icon('down', 16)}</span></label>`
}
function footer(label, cancel = 'Cancelar', action = 'close') {
  return `<div class="form-error" role="alert" hidden></div><div class="dialog-actions">
    <button type="button" class="secondary" data-action="${action}">${cancel}</button>
    <button type="submit" class="primary">${label}</button></div>`
}
function createForm() {
  panel('Novo chamado', `<form id="new-form"><div class="form-body">
    <label>Assunto<input name="subject" minlength="3" maxlength="100" placeholder="Resuma o incidente" required autofocus></label>
    <div class="pair"><label>Serviço afetado<input name="service" minlength="2" maxlength="70" required placeholder="Ex. auth-gateway"></label>
    ${select('channel', 'Origem', channels, view.channel || 'monitor')}</div>
    <label>Descrição<textarea name="description" rows="4" minlength="3" maxlength="2000" placeholder="Descreva o que aconteceu…" required></textarea></label>
    <div class="pair">${select('priority', 'Prioridade', priorities, view.priority || 'normal')}
    ${select('assignee', 'Responsável', assignees, view.scope === 'mine' ? view.actor : 'none')}</div>
    <p class="hint">Ambiente de demonstração. Use apenas dados fictícios.</p>
    </div>${footer('Criar chamado')}</form>`)
}
function history(event) {
  return `<li><div class="event-meta">${staff(event.actor)}<b>${agents[event.actor]}</b><time>${fullTime(event.at)}</time></div>
    <p>${describe(event)}</p>${event.note ? '<blockquote>' + esc(event.note) + '</blockquote>' : ''}</li>`
}
function triage(ticket) {
  const result = suggest(ticket.subject + ' ' + ticket.description)
  if (!result) return '<section class="ai">Sem correspondência clara. Faça a triagem manual.</section>'
  return `<section class="ai"><strong>${icon('activity', 16)} Triagem local · ${result.category}</strong>
    <p>${result.note}</p><small>Termos em comum · ${result.terms.join(', ')}</small>
    <button data-action="suggest" type="button">Incluir na nota</button></section>`
}
function detail(id, note = '') {
  const t = byId(id)
  if (!t) return
  activeTicket = { id: t.id, version: t.version }
  panel('Chamado #' + t.id, `<form id="edit-form">
    <div class="form-body details"><section>
      <div class="contact">${avatar(t.service, tone(t.id))}<strong>${esc(t.service)}</strong>${icon(t.channel, 16)}${channels[t.channel]}</div>
      <h3>${esc(t.subject)}</h3><p class="description">${esc(t.description)}</p></section>
      ${triage(t)}
      <div class="pair">${select('status', 'Status', statuses, t.status)}${select('priority', 'Prioridade', priorities, t.priority)}</div>
      <div class="owner">${select('assignee', 'Responsável', assignees, t.assignee)}
      <button type="button" class="secondary" data-action="take" ${t.assignee === view.actor ? 'disabled' : ''}>Assumir</button></div>
      <label>Nota interna<textarea name="note" rows="3" maxlength="1500" placeholder="Registre uma atualização para a equipe…">${esc(note)}</textarea></label>
      <section class="timeline"><h4>Histórico <span>${t.events.length}</span></h4>
      <ol>${[...t.events].reverse().map(history).join('')}</ol></section>
    </div>${footer('Salvar alterações')}</form>`, true)
}
function filterForm() {
  panel('Filtrar chamados', `<form id="filters"><div class="form-body">
    ${select('status', 'Status', { '': 'Todos os status', ...statuses }, view.status)}
    ${select('priority', 'Prioridade', { '': 'Todas as prioridades', ...priorities }, view.priority)}
  </div>${footer('Aplicar filtros', 'Limpar', 'clear-filters')}</form>`)
}
function activity() {
  const entries = tickets.flatMap(t => t.events.map(event => ({ t, event })))
    .sort((a, b) => b.event.at - a.event.at).slice(0, 15)
  panel('Atividade recente', '<div class="feed">' + entries.map(({ t, event }) =>
    `<button data-action="detail" data-value="${t.id}">${staff(event.actor)}<span>
      <strong>#${t.id} · ${esc(t.subject)}</strong><small>${agents[event.actor]} · ${since(event.at)}</small>
      ${describe(event)}</span></button>`).join('') + '</div>', true)
}
function help() {
  panel('Ajuda e atalhos', `<div class="copy">
    <h3>Como usar a fila</h3><p>Abra um chamado, selecione o responsável e atualize o status. Salve as alterações para registrar o evento no histórico.</p>
    <p>Os cartões filtram o status na lista atual. Os gráficos mostram as contagens ao fim de cada um dos últimos sete dias, incluindo o momento atual.</p>
    <p>Use o nome no menu lateral para simular outro atendente. A origem identifica quem sinalizou o incidente. Os alertas da fila inicial são simulados.</p>
    <h3>Triagem local</h3><p>O sistema compara o texto do chamado a cinco roteiros técnicos por similaridade TF–IDF. Revise as sugestões antes de incluir uma nota.</p><h3>Dados de exemplo</h3>
    <p>${isDemo ? (store.volatile ? 'As alterações ficam na memória e são perdidas ao recarregar.' : 'As alterações ficam nesta aba até o fim da sessão. Use “Restaurar demo” para voltar aos exemplos iniciais.') :
      'A API salva os chamados no SQLite deste computador. Recarregue para consultar mudanças de outra janela.'} Use somente dados fictícios.</p>
    <p class="keys"><kbd>N</kbd> Novo chamado <kbd>/</kbd> Buscar <kbd>Esc</kbd> Fechar</p></div>`)
}

function showError(form, error) {
  const el = form.querySelector('.form-error')
  el.hidden = false
  el.textContent = error instanceof TypeError ? 'Não foi possível acessar a API. Tente novamente.' : error.message
  if (error.status === 409) el.insertAdjacentHTML('beforeend', ' <button type="button" data-action="refresh">Recarregar histórico e manter a nota</button>')
  el.scrollIntoView({ block: 'nearest' })
}

dialog.addEventListener('submit', async event => {
  event.preventDefault()
  const form = event.target
  const data = Object.fromEntries(new FormData(form))
  if (form.id === 'filters') {
    Object.assign(view, data, { page: 1 })
    render()
    dialog.close()
    return
  }
  const submit = form.querySelector('[type=submit]')
  if (submit.disabled) return
  submit.disabled = true
  const adding = form.id === 'new-form'
  data.actor = view.actor
  try {
    const item = adding ? await store.create(data) :
      await store.change(activeTicket.id, { ...data, version: activeTicket.version })
    tickets = [item, ...tickets.filter(t => t.id !== item.id)]
    if (adding) resetView()
    else render()
    if (dialog.contains(form)) dialog.close()
    notify('Chamado #' + item.id + (adding ? ' criado.' : ' atualizado.'))
  } catch (error) {
    showError(form, error)
  } finally { submit.disabled = false }
})

const actions = {
  menu: () => menu($('#menu').getAttribute('aria-expanded') !== 'true'),
  scope: scope => { if (compact.matches) menu(false); resetView({ scope }) },
  channel: channel => { if (compact.matches) menu(false); resetView({ channel }) },
  metric: status => { view.status = view.status === status ? '' : status; view.page = 1; metrics(); table(); $('#metrics [data-value="' + status + '"]').focus({ preventScroll: true }) },
  page: delta => { view.page += Number(delta); table(); $('.queue').scrollIntoView({ block: 'nearest' }) },
  new: createForm,
  detail,
  suggest: () => {
    const t = byId(activeTicket.id)
    const result = suggest(t.subject + ' ' + t.description)
    const field = $('#edit-form textarea')
    if (!field.value.includes(result.note)) {
      const updated = [field.value, result.note].filter(Boolean).join('\n')
      if (updated.length > field.maxLength) {
        showError($('#edit-form'), new Error('Reduza a nota antes de incluir a sugestão.'))
        return
      }
      field.value = updated
    }
    field.focus()
  },
  take: () => { $('#edit-form select[name=assignee]').value = view.actor; $('[data-action=take]').disabled = true },
  filter: filterForm,
  close: () => dialog.close(),
  sort: () => sortMenu($('#sort-options').hidden),
  order: sort => { view.sort = sort; view.page = 1; table(); $('#sort').focus() },
  clear: () => resetView(),
  'clear-filters': () => { Object.assign(view, { status: '', priority: '', page: 1 }); render(); dialog.close() },
  remove: field => { view[field] = ''; view.page = 1; metrics(); table() },
  activity, help,
  agent: () => panel('Trocar atendente', '<div class="agents"><p>Simule a fila de outro atendente.</p>' +
    Object.entries(agents).map(([key, name]) => `<button data-action="switch" data-value="${key}">${staff(key)}${name}${key === view.actor ? icon('check') : ''}</button>`).join('') + '</div>'),
  switch: actor => { dialog.close(); resetView({ actor, scope: 'mine' }); notify('Atendente atual: ' + agents[actor]) },
  reset: () => panel('Restaurar demonstração?', `<div class="copy"><p>Os chamados e as alterações desta sessão serão substituídos pelos exemplos iniciais.</p></div>
    <div class="dialog-actions"><button class="secondary" data-action="close">Cancelar</button><button class="primary" data-action="restore">Restaurar</button></div>`),
  restore: async () => { if (!isDemo) return; store.reset(); tickets = await store.list(); dialog.close(); resetView({ actor: 'ana' }); notify('Exemplos restaurados.') },
  refresh: async () => {
    const form = $('#edit-form')
    try {
      tickets = await store.list()
      render()
      if (dialog.open && dialog.contains(form)) detail(activeTicket.id, form.elements.note.value)
    } catch (error) { showError(form, error) }
  },
  retry: () => location.reload()
}

document.addEventListener('click', event => {
  const target = event.target.closest('[data-action]')
  const action = target?.dataset.action
  if (action !== 'sort') sortMenu(false)
  if (action) {
    if (Object.hasOwn(actions, action)) actions[action](target.dataset.value)
    return
  }
  const row = event.target.closest('[data-ticket]')
  if (row) detail(row.dataset.ticket)
})
dialog.addEventListener('change', event => {
  if (event.target.name === 'assignee' && $('#edit-form')) {
    $('[data-action=take]').disabled = event.target.value === view.actor
  }
})
document.addEventListener('keydown', event => {
  if (dialog.open || event.ctrlKey || event.altKey || event.metaKey) return
  if (event.key === 'Escape') {
    sortMenu(false)
    if (compact.matches) menu(false)
  }
  if (!loaded || event.target.matches('input,select,textarea') || document.body.classList.contains('menu-open')) return
  if (event.key === '/') { event.preventDefault(); $('#search').focus() }
  if (event.key.toLowerCase() === 'n') { event.preventDefault(); createForm() }
})
$('#search').addEventListener('input', event => {
  view.query = event.target.value
  view.page = 1
  table()
})
for (const el of document.querySelectorAll('[data-icon]')) el.innerHTML = icon(el.dataset.icon, 19)
compact.addEventListener('change', () => menu(!compact.matches))
menu(!compact.matches)
$('#reset').hidden = !isDemo
$('#mode').textContent = isDemo ? 'Demonstração' : 'API local'
try {
  tickets = await store.list()
  loaded = true
  render()
  if (isDemo && document.documentElement.hasAttribute('data-suite')) {
    const data = new URLSearchParams(location.hash.slice(1))
    const fields = ['minute', 'latency', 'cpu', 'errors', 'score', 'impact']
    const numeric = key => Number(data.get(key)).toLocaleString('pt-BR', { maximumFractionDigits: 4 })
    if (/^nebula\.[a-z]{2,20}$/.test(data.get('module')) &&
        fields.every(k => /^\d{1,5}(\.\d{1,4})?$/.test(data.get(k)))) {
      createForm()
      const form = $('#new-form').elements
      form.subject.value = 'Anomalia de telemetria em ' + data.get('module')
      form.service.value = data.get('module')
      form.channel.value = 'monitor'
      form.priority.value = 'high'
      form.description.value = [
        'Pulso · Minuto ' + numeric('minute') + ' · Score ' + numeric('score'),
        'Latência p95 de ' + numeric('latency') + ' ms, erros de ' + numeric('errors') +
          '% e CPU de ' + numeric('cpu') + '%.',
        'Nexo · ' + numeric('impact') + ' módulos potencialmente afetados na análise estática.',
        'Hipótese inicial para revisão. A causa raiz ainda precisa ser confirmada.'
      ].join('\n')
      window.history.replaceState(null, '', location.pathname)
    }
  }
  setInterval(() => {
    for (const time of document.querySelectorAll('.updated time')) time.textContent = since(Date.parse(time.dateTime))
  }, 30000)
} catch {
  $('#rows').setAttribute('aria-busy', 'false')
  $('#rows').innerHTML = '<div class="empty"><strong>Não foi possível carregar a fila.</strong><button data-action="retry" class="secondary">Tentar novamente</button></div>'
}
