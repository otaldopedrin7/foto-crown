# Pedro Rodrigues

**Desenvolvedor Full Stack** · JavaScript, Node.js, Python e SQL

Construo ferramentas para investigar falhas de software. Os três projetos abaixo acompanham um incidente desde o primeiro sinal de instabilidade até o registro da análise pelo time de plantão.

[**Abrir o portfólio interativo**](https://pedro-rodrigues-labs.gigglyigloo256.chatgpt.site) · [Ver os testes automatizados](https://github.com/otaldopedrin7/foto-crown/actions?query=branch%3Aportfolio)

## Experimente um incidente

Comece no [Pulso](https://pedro-rodrigues-labs.gigglyigloo256.chatgpt.site/pulso/) e mantenha o cenário **Instabilidade da API**. O minuto 152 tem latência p95 de 751 ms. Selecione **Investigar no Nexo**. O módulo `nebula.pipeline` tem três dependentes. Selecione **Abrir no Atende**, revise os dados e salve o chamado. A triagem sugere um roteiro de infraestrutura e registra as decisões no histórico.

Essas medições e relações são simuladas. A sequência ajuda a investigar uma hipótese. Um pico de latência, por si só, não identifica a causa de uma falha.

## Projetos

| Ferramenta | Problema que resolve | Onde revisar o código |
| --- | --- | --- |
| [**Pulso**](pulso) · [Demo](https://pedro-rodrigues-labs.gigglyigloo256.chatgpt.site/pulso/) | Detecta combinações atípicas de latência, CPU e erros em uma série de métricas. | [Isolation Forest em JavaScript](pulso/public/forest.js) · [CLI](pulso/cli.js) · [Testes](pulso/tests/detector.test.js) |
| [**Nexo**](nexo) · [Demo](https://pedro-rodrigues-labs.gigglyigloo256.chatgpt.site/nexo/) | Mapeia dependentes e ciclos antes de uma alteração em um projeto Python. | [Analisador de AST e grafos](nexo/nexo.py) · [Testes](nexo/tests/test_nexo.py) |
| [**Atende**](atende) · [Demo](https://pedro-rodrigues-labs.gigglyigloo256.chatgpt.site/atende/) | Organiza a resposta a incidentes e detecta edições concorrentes na API local. | [SQLite](atende/server/database.js) · [Triagem TF–IDF](atende/public/triage.js) · [Testes da API](atende/tests/api.test.js) |

## Como os dados circulam

```mermaid
flowchart TD
    A["Métricas simuladas"] --> C["Pulso"]
    B["CSV local"] --> C
    C --> D["Exportar pontuações"]
    C -->|"Somente simulação"| E["Nexo"]
    F["Análise estática de Python"] --> E
    E --> G["Mapa de impacto"]
    G -->|"Exemplo integrado"| H["Revisão humana no Atende"]
    H --> I["Histórico da sessão"]
```

A demonstração pública roda no navegador. Os arquivos importados ficam na aba do visitante. O Atende também possui um servidor Node.js separado com SQLite, histórico transacional e controle de versão. O README de cada pasta explica as decisões técnicas, os limites e as referências consultadas.

## Verificação local

Com Node.js 24 e Python 3.12, rode os comandos a partir desta branch. Os projetos usam bibliotecas nativas.

```sh
git clone --branch portfolio --single-branch https://github.com/otaldopedrin7/foto-crown.git pedro-labs
cd pedro-labs
python3 verify.py
python3 suite.py dist
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Abra [127.0.0.1:8000](http://127.0.0.1:8000). Para testar o backend persistente, execute `cd atende` e `npm start` em outro terminal. Acesse [127.0.0.1:3000](http://127.0.0.1:3000).

O [script de verificação](verify.py) executa as suítes dos três projetos, verifica a sintaxe do JavaScript e confere os pacotes de distribuição. O [fluxo de integração contínua](.github/workflows/portfolio.yml) repete essas verificações em cada alteração desta branch.
