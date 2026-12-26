import { generate, incidents, parseCSV, report, scoreSeries } from './metrics.js'

const $ = selector => document.querySelector(selector)
const names = ['Latência p95', 'Taxa de erros', 'Uso de CPU']
const units = ['ms', '%', '%']
const number = (v, digits = 2) => v.toLocaleString('pt-BR', { maximumFractionDigits: digits })
let points, windows, current, uploaded
let metric = 0
const threshold = () => Number($('#limit').value) / 100

function load(rows) {
  points = scoreSeries(rows)
  $('#position').max = points.length - 1
  current = points.reduce((best, p, i) => p.row[1] > points[best].row[1] ? i : best, 0)
  $('#subtitle').textContent = $('#scenario').value === 'upload'
    ? 'Arquivo local · Referência de 64 amostras' : 'Telemetria simulada · Amostragem a cada minuto'
  analyze()
}

function analyze() {
  const cut = threshold()
  windows = incidents(points, cut)
  $('#value').textContent = number(cut)
  $('#n').textContent = points.length
  $('#alerts').textContent = points.filter(p => p.score >= cut).length
  $('#windows').textContent = windows.length + (windows.length === 1 ? ' janela' : ' janelas')
  $('#list').innerHTML = windows.slice(0, 50).map(({ start, end, peak }) => {
    const [minute, latency, error, cpu] = points[peak].row
    const span = start === end ? minute : points[start].row[0] + '–' + points[end].row[0]
    return `<button class="row" data-index="${peak}"><span>Min. ${span}</span>
      <span>${number(latency)} ms</span><span>${number(error)}% erros</span>
      <span>${number(cpu)}% CPU</span><span>Pico no min. ${minute}</span>
      <b>Score ${number(points[peak].score, 3)}</b></button>`
  }).join('') || '<p>Nenhuma amostra atingiu o limiar atual.</p>'
  if (windows.length > 50) $('#list').insertAdjacentHTML('beforeend', '<p>Primeiras 50 janelas. Exporte para consultar a série completa.</p>')
  const inspect = $('#inspect')
  inspect.hidden = !document.documentElement.hasAttribute('data-suite') ||
    $('#scenario').value === 'upload' || windows.length === 0
  inspect.onclick = () => {
    const peak = points[current].score >= cut ? current :
      points.reduce((best, point, i) => point.score > points[best].score ? i : best, 0)
    const point = points[peak]
    const [minute, latency, errors, cpu] = point.row
    const data = new URLSearchParams({ minute, latency, errors, cpu, score: point.score.toFixed(3) })
    location.href = '../nexo/#' + data
  }
  draw()
}

function draw() {
  const chart = $('#chart')
  const w = chart.clientWidth, h = chart.clientHeight
  const left = 52, width = w - left - 23, height = h - 56
  const values = points.map(p => p.row[metric + 1])
  const ceiling = Math.max(1, Math.max(...values) * 1.12)
  const x = i => left + i / (points.length - 1) * width
  const y = i => 16 + (1 - values[i] / ceiling) * height
  const coords = values.map((_, i) => x(i).toFixed(1) + ',' + y(i).toFixed(1)).join(' ')
  const baseline = height + 16
  let grid = '', marks = ''
  for (let tick = 0; tick < 5; tick++) {
    const py = 16 + tick * height / 4
    const tickValue = ceiling * (1 - tick / 4)
    grid += `<path d="M${left} ${py}h${width}" stroke="#2b363b" stroke-dasharray="3 5"/>
      <text x="${left - 8}" y="${py + 4}" text-anchor="end">${number(tickValue, ceiling < 10 ? 1 : 0)}</text>`
  }
  const steps = w < 470 ? 3 : 6
  for (let i = 0; i <= steps; i++) {
    const index = Math.round(i * (values.length - 1) / steps)
    grid += `<text x="${x(index)}" y="${h - 12}" text-anchor="middle">${points[index].row[0]}m</text>`
  }
  for (const { start, end } of windows) {
    marks += `<rect x="${x(start) - 2}" y="14" width="${x(end)-x(start)+4}" height="${height}" fill="#ffac7410"/>`
  }
  points.forEach((point, i) => {
    if (point.score >= threshold()) marks += `<circle cx="${x(i)}" cy="${y(i)}" r="3.3" fill="#ffac74" stroke="#12181c"/>`
  })
  chart.innerHTML = `<svg role="img" aria-label="${names[metric]} em ${points.length} medições" viewBox="0 0 ${w} ${h}">
    <defs><linearGradient id="fill" x2="0" y2="1"><stop stop-color="#45edc3" stop-opacity=".35"/><stop offset="1" stop-color="#45edc3" stop-opacity="0"/></linearGradient></defs>
    ${grid}<polygon points="${left},${baseline} ${coords} ${x(values.length - 1)},${baseline}" fill="url(#fill)"/>
    <polyline points="${coords}" fill="none" stroke="#56e4c0" stroke-width="2" stroke-linejoin="round"/>${marks}
    <path d="M${x(current)} 10V${baseline}" stroke="#c5e5de" stroke-dasharray="3 4"/>
    <circle cx="${x(current)}" cy="${y(current)}" r="5" fill="#112320" stroke="#edfbff" stroke-width="2"/></svg>`
  const p = points[current]
  $('#metrics').innerHTML = names.map((name, i) =>
    `<button data-metric="${i}" aria-pressed="${i === metric}">${name}<strong>${number(p.row[i + 1])}<small>${units[i]}</small></strong></button>`).join('')
  $('#legend').textContent = names[metric]
  $('#position').value = current
  $('#at').textContent = 'Min. ' + p.row[0]
  $('#score').textContent = 'Score ' + number(p.score, 3)
  $('#score').classList.toggle('orange', p.score >= threshold())
  for (const row of document.querySelectorAll('.row')) row.setAttribute('aria-pressed', Number(row.dataset.index) === current)
}

$('#position').oninput = e => { current = Number(e.target.value); draw() }
$('#limit').oninput = analyze
$('#scenario').onchange = e => load(e.target.value === 'upload' ? uploaded : generate(e.target.value))
$('#chart').onclick = e => {
  const plot = $('#chart').getBoundingClientRect()
  const ratio = (e.clientX - plot.left - 52) / (plot.width - 75)
  current = Math.round(Math.max(0, Math.min(1, ratio)) * (points.length - 1))
  draw()
}
$('#metrics').onclick = e => {
  const button = e.target.closest('button')
  if (button) {
    metric = Number(button.dataset.metric)
    draw()
    $('#metrics button[aria-pressed=true]').focus({ preventScroll: true })
  }
}
$('#list').onclick = e => {
  const button = e.target.closest('button')
  if (!button) return
  current = Number(button.dataset.index)
  draw()
  $('.plot').scrollIntoView({ block: 'nearest' })
}
$('#import').onclick = () => { $('#error').textContent = ''; $('dialog').showModal() }
$('#file').onchange = async event => {
  const file = event.target.files[0]
  if (!file) return
  try {
    if (file.size > 1_000_000) throw new Error('O limite de importação é 1 MB.')
    uploaded = parseCSV(await file.text())
    $('option[value=upload]').hidden = false
    $('#scenario').value = 'upload'
    load(uploaded)
    $('dialog').close()
  } catch (error) { $('#error').textContent = error.message }
  finally { event.target.value = '' }
}
$('#export').onclick = () => {
  const file = new Blob([report(points, threshold())], { type: 'text/csv;charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = 'pulso-analise.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 2000)
}
load(generate())
new ResizeObserver(draw).observe($('#chart'))
