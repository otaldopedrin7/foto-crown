// Isolation Forest de referência, escrito para vetores densos de métricas.
// As duas superfícies (CLI e navegador) usam o mesmo algoritmo.
export function randomSource(seed) {
  let value = seed >>> 0
  return () => {
    value = (Math.imul(1664525, value) + 1013904223) >>> 0
    return value / 4294967296
  }
}

// Profundidade esperada de uma busca sem sucesso em uma árvore binária aleatória.
export function correction(n) {
  let harmonic = 0
  for (let i = 1; i < n; i++) harmonic += 1 / i
  return n > 1 ? 2 * (harmonic - (n - 1) / n) : 0
}

function tree(rows, depth, limit, rng) {
  if (rows.length <= 1 || depth >= limit) return { distance: depth + correction(rows.length) }
  const ranges = rows[0].map((_, axis) => {
    const values = rows.map(row => row[axis])
    return { axis, min: Math.min(...values), max: Math.max(...values) }
  }).filter(range => range.max > range.min)
  if (!ranges.length) return { distance: depth + correction(rows.length) }
  const { axis, min, max } = ranges[Math.floor(rng() * ranges.length)]
  const cut = min + rng() * (max - min)
  const left = [], right = []
  for (const row of rows) (row[axis] <= cut ? left : right).push(row)
  if (!right.length || !left.length) return { distance: depth + correction(rows.length) }
  return { axis, cut, left: tree(left, depth + 1, limit, rng), right: tree(right, depth + 1, limit, rng) }
}

function distance(node, row) {
  while (node.distance === undefined) node = row[node.axis] <= node.cut ? node.left : node.right
  return node.distance
}

function sample(rows, size, rng) {
  const shuffled = rows.slice()
  for (let i = 0; i < size; i++) {
    const j = i + Math.floor(rng() * (rows.length - i))
    ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
  }
  return shuffled.slice(0, size)
}

export function fit(rows, { seed = 97, trees = 128, sampleSize = 64 } = {}) {
  const width = rows[0]?.length
  function check(row) {
    if (!width || !Array.isArray(row) || row.length !== width || !row.every(Number.isFinite)) {
      throw new Error('As métricas devem ter dimensões consistentes e valores finitos.')
    }
  }
  if (rows.length < 2 || !Number.isInteger(trees) || trees < 1 || !Number.isInteger(sampleSize) || sampleSize < 2) {
    throw new Error('Amostragem inválida.')
  }
  rows.forEach(check)
  const size = Math.min(sampleSize, rows.length)
  const rng = randomSource(seed)
  const limit = Math.ceil(Math.log2(size))
  const normalizer = correction(size)
  const forest = Array.from({ length: trees }, () => tree(sample(rows, size, rng), 0, limit, rng))
  return row => {
    check(row)
    const average = forest.reduce((sum, node) => sum + distance(node, row), 0) / forest.length
    return 2 ** (-average / normalizer)
  }
}
