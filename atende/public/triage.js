// Busca local por similaridade TF–IDF. Os exemplos são originais e intencionalmente pequenos.
const playbooks = [
  ['Identidade', 'login expira sessão token autenticação acesso conta senha sso oauth credencial 401 403 código permissão', 'Confira validade e escopo da sessão, horário do dispositivo e eventos do provedor de identidade. Nunca peça senhas ou tokens.'],
  ['Infraestrutura', 'servidor indisponível cpu memória latência rede 502 timeout proxy dns conexão limite 503 tráfego api réplica disco cache cluster', 'Compare a janela do incidente com latência, taxa de erros e saturação por serviço. Verifique se houve mudança recente.'],
  ['Dados', 'banco postgres sql dados consulta lenta índice conexão pool réplica sincronização migração fila registro backup duplicados', 'Compare o tempo das consultas com a ocupação do pool. Verifique bloqueios e a última migração antes de alterar dados.'],
  ['Entrega contínua', 'deploy pipeline versão build compilação imagem contêiner ambiente testes ci release publicação artefato pacote docker', 'Registre a versão afetada. Compare os logs do pipeline com o último build bem-sucedido e confirme o ambiente de destino.'],
  ['Aplicação web', 'tela página navegador botão painel safari aplicativo interface mobile carregamento formulário componente js arquivo upload frontend', 'Tente reproduzir no mesmo navegador com dados fictícios. Registre a versão da aplicação e o primeiro erro do console.']
]

function tokens(text) {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]{2,}/g) ?? []
}
const corpus = playbooks.map(([, words]) => new Set(tokens(words)))
const vocabulary = new Set(corpus.flatMap(doc => [...doc]))
const idf = new Map([...vocabulary].map(term => [term, 1 + Math.log((1 + corpus.length) /
  (1 + corpus.filter(doc => doc.has(term)).length))]))

export function suggest(text) {
  const vector = new Map()
  for (const term of tokens(text)) {
    if (idf.has(term)) vector.set(term, (vector.get(term) || 0) + idf.get(term))
  }
  const norm = Math.hypot(...vector.values())
  if (!norm) return null
  const ranked = playbooks.map(([category, , note], i) => {
    const terms = [...vector.keys()].filter(term => corpus[i].has(term))
    const dot = terms.reduce((sum, term) => sum + vector.get(term) * idf.get(term), 0)
    const length = Math.hypot(...[...corpus[i]].map(term => idf.get(term)))
    return { category, terms, note, score: dot / (norm * length) }
  }).sort((a, b) => b.score - a.score)
  if (ranked[0].score < 0.12 || ranked[0].score - ranked[1].score < 0.035) return null
  return ranked[0]
}
