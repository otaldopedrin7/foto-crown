# Atende

Central de incidentes para uma equipe de plantão. Quando duas pessoas tentam assumir a mesma ocorrência, a API preserva a primeira gravação e informa a segunda sobre o conflito.

**JavaScript · Node.js 24 · SQLite · API HTTP · TF–IDF**

## Experimente

1. Busque o incidente `#1045` sobre o pool de conexões do Postgres.
2. Confira os termos da triagem, clique em **Assumir** e altere o status para **Em atendimento**.
3. Revise o roteiro sugerido, inclua uma nota e salve. Reabra o chamado e compare os eventos.
4. Para reproduzir uma disputa na versão com API, abra o mesmo chamado em duas abas. Salve na primeira e depois na segunda. A segunda gravação recebe HTTP 409 e a interface oferece recarregar o histórico preservando o rascunho da nota.

## Rodar localmente

Com Node.js 24 ou superior, execute os comandos na pasta do projeto. O pacote usa somente módulos nativos.

```sh
npm run check
npm test
npm start
```

Abra [127.0.0.1:3000](http://127.0.0.1:3000). Na primeira inicialização o servidor cria `data/atende.sqlite` com 24 incidentes fictícios. Defina `PORT` para escolher outra porta.

A versão estática de `public/` usa a sessão de cada aba. A versão iniciada por `npm start` usa a API com persistência em disco. A troca de atendente é uma simulação. Use apenas dados fictícios e mantenha o servidor restrito ao computador local.

## Onde começar a revisão

- [Regras da fila](public/domain.js) valida entradas, ordenação, filtros e histórico. Os gráficos reconstroem o status a partir dos eventos.
- [Triagem](public/triage.js) compara termos do incidente com cinco roteiros técnicos por similaridade de cosseno. A ausência de termos úteis ou um empate próximo deixa a decisão com a equipe. As notas são revisadas antes de serem salvas.
- [Persistência](server/database.js) grava a atualização e o evento na mesma transação. A chave composta `(ticketId, version)` impede dois eventos com a mesma versão.
- [Testes de integração](tests/api.test.js) usam um servidor efêmero e o SQLite real para verificar concorrência, entradas inválidas e reinicialização.

## API local

| Método | Rota | Efeito |
| --- | --- | --- |
| GET | `/api/health` | Estado do processo |
| GET | `/api/tickets` | Fila com histórico |
| GET | `/api/tickets/:id` | Um chamado |
| POST | `/api/tickets` | Abre o chamado na versão 1 |
| PATCH | `/api/tickets/:id` | Altera prioridade, responsável, status ou nota |

```sh
curl -s http://127.0.0.1:3000/api/tickets \
  -H 'Content-Type: application/json' \
  -d '{"actor":"ana","subject":"Timeout na API","service":"edge-api","description":"Latência elevada no proxy","channel":"monitor","priority":"high"}'
```

Para atualizar, use o identificador retornado e envie `actor`, `version` e as mudanças. As operações aceitam JSON de até 16 KiB. Os identificadores permitidos estão no início de [domain.js](public/domain.js).

## Escopo e referência

A versão atual carrega todo o histórico para facilitar a reprodução local. Uma instalação compartilhada precisaria de autenticação, autorização por equipe e paginação no servidor. A triagem faz recuperação lexical e não determina a causa do incidente.

A separação entre estado, responsável e prioridade foi estudada no [modelo de conversas do Chatwoot](https://github.com/chatwoot/chatwoot/blob/develop/app/models/conversation.rb). O modelo de eventos, os roteiros, o código e a interface foram construídos para este projeto.
