import { createTicket, updateTicket } from './domain.js'

// Serviço, assunto, contexto, origem, prioridade, responsável, status e minutos desde a última ação.
const examples = [
  ['auth-gateway', 'Erro 502 na API de autenticação', 'O proxy da API passou a retornar 502 em três regiões. O servidor responde com latência alta.', 'monitor', 'urgent', 'ana', 'open', 2],
  ['deploy-runner', 'Pipeline falha na etapa de build', 'O pipeline de deploy parou durante a compilação do contêiner em ambiente de testes.', 'build', 'high', 'bruno', 'working', 8],
  ['identity-sso', 'Sessão expira ao entrar pelo SSO', 'Após o login, a sessão expira antes de concluir a autenticação.', 'team', 'normal', 'clara', 'waiting', 15],
  ['postgres-core', 'Pool de conexões do Postgres saturado', 'O banco de dados atingiu o limite de conexão durante a migração. As consultas estão lentas.', 'monitor', 'high', 'none', 'open', 23],
  ['web-console', 'Painel não carrega no Safari', 'A página de métricas fica em branco ao abrir o painel pelo navegador do celular.', 'team', 'low', 'ana', 'solved', 36],
  ['nebula.pipeline', 'Aumento de latência no cluster', 'A latência da rede subiu após o pico de tráfego. Uma réplica do servidor ficou indisponível.', 'monitor', 'normal', 'diego', 'working', 48],
  ['migration-job', 'Migração com registros duplicados', 'A consulta SQL retornou dados duplicados após a migração do banco.', 'build', 'high', 'none', 'open', 62],
  ['file-gateway', 'Erro no upload de arquivos', 'O botão de upload não responde ao selecionar um arquivo no navegador.', 'team', 'low', 'bruno', 'waiting', 90],
  ['container-registry', 'Imagem Docker sem a versão esperada', 'O pipeline publicou uma imagem antiga no ambiente de testes.', 'build', 'normal', 'none', 'open', 180],
  ['auth-mailer', 'Código de acesso não recebido', 'Ao entrar na conta, o código de autenticação não chega.', 'team', 'normal', 'ana', 'working', 245],
  ['search-cluster', 'Pico de CPU no servidor de busca', 'O cluster está com CPU acima da média e lentidão na API.', 'monitor', 'urgent', 'diego', 'working', 330],
  ['web-mobile', 'Atualização do app no celular', 'Uma tela do aplicativo está desalinhada no navegador mobile.', 'team', 'normal', 'clara', 'solved', 620],
  ['metrics-gateway', 'Acesso ao painel de métricas', 'O login via SSO retorna erro 403 mesmo com a permissão atualizada.', 'team', 'low', 'bruno', 'solved', 990],
  ['integration-tests', 'Testes instáveis na integração contínua', 'O build falha em testes intermitentes no pipeline de CI.', 'build', 'normal', 'none', 'open', 1190],
  ['token-service', 'Falha ao renovar o token', 'A sessão de autenticação expira mesmo após renovar a credencial de acesso.', 'monitor', 'high', 'ana', 'waiting', 1490],
  ['sync-replica', 'Sincronização de dados atrasada', 'Uma réplica do banco Postgres está com dados antigos.', 'monitor', 'normal', 'diego', 'solved', 1880],
  ['dashboard', 'Filtro de datas no dashboard', 'O componente de datas do painel não aceita edição no navegador Safari.', 'team', 'low', 'clara', 'solved', 2360],
  ['backup-nightly', 'Backup diário incompleto', 'O backup do banco de dados falhou durante uma migração SQL.', 'monitor', 'high', 'ana', 'working', 2700],
  ['edge-dns', 'Registro de DNS desatualizado', 'O acesso ao servidor apresenta timeout de rede após a alteração de DNS.', 'monitor', 'low', 'none', 'open', 3350],
  ['iam-service', 'Permissão de acesso para novo membro', 'A nova conta ainda não recebeu a permissão para concluir o login.', 'team', 'low', 'bruno', 'solved', 4150],
  ['model-worker', 'Limite de memória do serviço', 'O servidor está perto do limite de memória desde o aumento de tráfego.', 'monitor', 'normal', 'ana', 'solved', 5860],
  ['release-pipeline', 'Erro de publicação do pacote', 'O artefato da release não está disponível após o deploy no ambiente de testes.', 'build', 'high', 'diego', 'solved', 7640],
  ['query-engine', 'Busca lenta por índice ausente', 'O banco de dados teve queda de desempenho ao executar uma consulta SQL.', 'monitor', 'normal', 'bruno', 'solved', 8160],
  ['web-export', 'Botão de exportação sem resposta', 'O botão da página não funciona no navegador mobile.', 'team', 'low', 'clara', 'solved', 9860]
]

const notes = {
  working: 'Iniciei a análise dos registros e avisei o time de plantão.',
  waiting: 'Solicitei uma nova amostra de logs à equipe responsável.',
  solved: 'A equipe validou a correção. O serviço voltou a operar normalmente.'
}

export function seed(now = Date.now()) {
  return examples.map(([service, subject, description, channel, priority, assignee, status, minutes], index) => {
    const end = now - minutes * 60_000
    const actor = assignee === 'none' ? 'ana' : assignee
    const start = status === 'open' ? end : end - (1 + index % 5) * 86_400_000
    let item = createTicket({ service, subject, description, channel, priority, assignee, actor }, 1048 - index, start)
    if (status === 'open') return item
    if (status !== 'working') {
      const middle = start + Math.floor((end - start) * 0.4)
      item = updateTicket(item, { version: 1, status: 'working', actor }, middle)
    }
    return updateTicket(item, { version: item.version, status, actor, note: notes[status] }, end)
  })
}
