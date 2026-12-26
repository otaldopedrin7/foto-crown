const $ = selector => document.querySelector(selector)
const svgNS = 'http://www.w3.org/2000/svg'
let graph, names, reverse, cycles, selected, reports
const short = name => name.split('.').at(-1)
const shorten = name => name.length > 17 ? name.slice(0, 15) + '…' : name

function element(tag, content, className) {
  const el = document.createElement(tag)
  el.textContent = content
  if (className) el.className = className
  return el
}
function svg(name, attributes, content = '') {
  const el = document.createElementNS(svgNS, name)
  for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value)
  el.textContent = content
  return el
}

function load(data, file = 'Exemplo · nebula') {
  const modules = data?.modules
  const keys = Object.keys(modules || {})
  const valid = items => Array.isArray(items) && items.every(x => typeof x === 'string' && Object.hasOwn(modules, x))
  if (data?.version !== 1 || !modules || Array.isArray(modules) || !keys.length || keys.length > 2000 ||
    keys.some(k => !k.length || k.length > 512 || !valid(modules[k])) ||
    !Array.isArray(data.cycles) || !data.cycles.every(group => valid(group) && group.length) ||
    !Array.isArray(data.warnings)) throw new Error('Formato inválido. Use um relatório v1 do Nexo.')
  $('#incident').hidden = file !== 'Exemplo · nebula' || !hasIncident
  graph = new Map(Object.entries(modules))
  names = keys.sort()
  reverse = new Map(names.map(name => [name, []]))
  let edges = 0
  for (const [node, imports] of graph) {
    for (const dep of imports) reverse.get(dep).push(node)
    edges += imports.length
  }
  reports = data.cycles
  cycles = new Set(reports.flat())
  $('#source').textContent = file
  $('#summary').textContent = names.length + ' módulos · ' + edges + ' importações internas · ' + data.warnings.length + ' avisos'
  $('#cycles').textContent = reports.length === 1 ? '1 grupo cíclico' : reports.length + ' grupos cíclicos'
  $('#cycles').disabled = !reports.length
  $('#search').value = ''
  focusModule(graph.has('nebula.pipeline') ? 'nebula.pipeline' : names[0])
}

function listButton(name, label = name) {
  const btn = element('button', label)
  btn.title = name
  btn.setAttribute('aria-pressed', name === selected)
  btn.classList.toggle('cyclic', cycles.has(name))
  btn.onclick = () => { $('#search').value = ''; focusModule(name) }
  return btn
}
function list() {
  const term = $('#search').value.toLowerCase()
  const matches = names.filter(n => n.toLowerCase().includes(term))
  const root = $('#modules')
  root.replaceChildren(...matches.slice(0, 100).map(name => listButton(name)))
  if (!matches.length) root.append(element('p', 'Nenhum módulo encontrado.'))
  if (matches.length > 100) root.append(element('p', 'Mostrando 100 de ' + matches.length + '. Refine a busca.'))
}

function focusModule(name) {
  selected = name
  const visited = new Set([name])
  for (const current of visited) {
    for (const parent of reverse.get(current)) visited.add(parent)
  }
  visited.delete(name)
  const parents = [...visited]
  const deps = graph.get(name)
  if (!$('#incident').hidden) {
    $('#incident p').textContent = 'Alerta do Pulso · Min. ' + alertData.get('minute') +
      ' · Latência p95 de ' + alertData.get('latency') + ' ms · Em análise: ' + name
    $('#register').onclick = () => {
      const evidence = new URLSearchParams(alertData)
      evidence.set('module', name)
      evidence.set('impact', String(parents.length))
      location.href = '../atende/#' + evidence
    }
  }
  list()
  const details = $('#details')
  details.replaceChildren(element('h2', 'Módulo em foco'), element('h3', name))
  const grid = element('div', '', 'counts')
  for (const [label, count] of [['Afetados', parents.length], ['Imports', deps.length]]) {
    const item = element('div', label)
    item.prepend(element('strong', count))
    grid.append(item)
  }
  details.append(grid)
  const group = reports.find(g => g.includes(name))
  if (group) details.append(element('p', 'Dependência circular em ' + group.join(', ') + '.', 'warning'))
  details.append(element('h2', 'Importado diretamente por'))
  const direct = reverse.get(name)
  if (!direct.length) details.append(element('p', 'Nenhum módulo interno.'))
  for (const key of direct.slice(0, 10)) details.append(listButton(key))
  if (direct.length > 10) details.append(element('p', 'E mais ' + (direct.length - 10) + ' módulos.'))
  details.append(element('p', 'O impacto inclui todos os módulos que dependem deste arquivo, direta ou indiretamente.'))
  $('#tip').textContent = (Math.max(parents.length, deps.length) > 7 ? 'O mapa exibe até 7 conexões por lado. ' : '') +
    'Selecione um módulo para explorar o alcance de uma mudança. O mapa mostra relações estáticas, sem executar código.'
  paint(parents.slice(0, 7), deps.slice(0, 7))
}

function paint(parents, deps) {
  const root = $('#map')
  root.replaceChildren()
  const height = Math.max(420, 55 + 60 * Math.max(parents.length, deps.length))
  root.style.height = height + 'px'
  const lines = svg('svg', { viewBox: '0 0 700 ' + height, preserveAspectRatio: 'none', 'aria-hidden': 'true' })
  root.append(lines)
  function node(name, center, y, role) {
    const button = listButton(name, shorten(short(name)))
    button.style.left = center / 7 + '%'
    button.style.top = y + 'px'
    button.classList.add(role)
    root.append(button)
  }
  for (const [side, related, title] of [[-1, parents, 'Afetados'], [1, deps, 'Imports']]) {
    const x = 350 + side * 246
    const label = element('span', title)
    label.style.left = x / 7 + '%'
    root.append(label)
    if (!related.length) {
      const empty = element('span', 'Nenhum')
      empty.style.left = x / 7 + '%'
      empty.style.top = '50%'
      root.append(empty)
    }
    related.forEach((name, i) => {
      const y = height / 2 + (i - (related.length - 1) / 2) * Math.min(86, (height - 98) / Math.max(related.length - 1, 1))
      const indirect = side === -1 && !reverse.get(selected).includes(name)
      const bend = 350 + side * 120
      const d = 'M350 ' + height / 2 + ' C' + bend + ' ' + height / 2 + ' ' + bend + ' ' + y + ' ' + x + ' ' + y
      lines.append(svg('path', { d, stroke: indirect ? '#9aabc0' : '#d4774f', 'stroke-width': 1.8,
        'stroke-dasharray': indirect ? '5 5' : 'none', fill: 'none' }))
      node(name, x, y, indirect ? 'indirect' : 'neighbor')
    })
  }
  node(selected, 350, height / 2, 'central')
}

const alertKeys = ['minute', 'latency', 'cpu', 'errors', 'score']
const fragment = new URLSearchParams(location.hash.slice(1))
const alertData = new URLSearchParams(alertKeys.map(k => [k, fragment.get(k) || '']))
const hasIncident = document.documentElement.hasAttribute('data-suite') &&
  alertKeys.every(k => /^\d{1,5}(\.\d{1,4})?$/.test(alertData.get(k)))

async function example() {
  try {
    const response = await fetch('./sample.json')
    load(await response.json())
  } catch { $('#summary').textContent = 'Falha ao abrir o exemplo. Tente novamente ou importe um relatório.' }
}
$('#cycles').onclick = () => {
  const index = reports.findIndex(group => group.includes(selected))
  $('#search').value = ''
  focusModule(reports[(index + 1) % reports.length][0])
}
$('#example').onclick = example
$('#search').oninput = list
$('#import').onclick = () => { $('#error').textContent = ''; $('dialog').showModal() }
$('#file').onchange = async event => {
  const file = event.target.files[0]
  if (!file) return
  try {
    if (file.size > 2_000_000) throw new Error('O tamanho máximo é 2 MB.')
    load(JSON.parse(await file.text()), file.name)
    $('dialog').close()
  } catch (error) {
    $('#error').textContent = error instanceof SyntaxError ? 'O arquivo não contém JSON válido.' : error.message
  } finally { event.target.value = '' }
}
example()
