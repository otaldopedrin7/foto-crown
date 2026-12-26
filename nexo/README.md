# Nexo

**Python · AST · Grafos · Linha de comando · Visualização SVG**

Antes de alterar uma biblioteca interna, quais módulos devem entrar na revisão? O Nexo percorre os imports declarados em arquivos Python e calcula o alcance potencial da mudança. A análise lê a árvore sintática sem importar nem executar o código do projeto.

## Rodar o exemplo

Requer Python 3.10 ou superior. Usa apenas a biblioteca padrão.

```sh
python3 nexo.py sample --impact nebula.pipeline
python3 nexo.py sample -o mapa.json
python3 -m unittest discover -s tests
python3 -m http.server 8000 --bind 127.0.0.1 --directory public
```

Abra [127.0.0.1:8000](http://127.0.0.1:8000) e selecione **Importar JSON** para ler `mapa.json`. O mapa inicial já corresponde ao [projeto de exemplo](sample/nebula). Ele contém 13 módulos e 22 relações internas. Uma mudança em `nebula.pipeline` pode afetar `api`, `cli` e `worker`. Clique em **1 grupo cíclico** para explorar a dependência mútua entre `events` e `queue`.

## Usar em integração contínua

```sh
python3 nexo.py src --fail-on-cycle -o dependencias.json
```

Aponte para a raiz de imports, normalmente a pasta acima do pacote. Um relatório completo retorna código 0. A análise incompleta retorna 1 e um ciclo com `--fail-on-cycle` retorna 2. O exemplo contém um ciclo intencional.

## Como funciona

1. [nexo.py](nexo.py) resolve imports absolutos e relativos contra os módulos encontrados no diretório.
2. O grafo reverso permite percorrer os dependentes diretos e transitivos. O ponto de partida não conta como impacto sobre si mesmo.
3. Duas travessias iterativas de Kosaraju localizam componentes fortemente conectados. A etapa de travessia custa O(V + E), além da ordenação usada no relatório.
4. O [visualizador](public/app.js) apresenta até sete relações por lado e permite buscar outro módulo. O relatório preserva o conjunto completo.

## Limites

O script ignora diretórios de ambientes, arquivos ocultos e links simbólicos encontrados na árvore. Processa até 2.000 módulos e arquivos de até 1 MB cada. O visualizador aceita JSON de até 2 MB. Imports dinâmicos, reexportações complexas e condições de execução exigem revisão humana. Os arquivos que não puderam ser analisados aparecem em `warnings`.

O JSON guarda nomes e relações entre módulos. Revise esses metadados antes de compartilhá-los. O mapa não envia arquivos para outro serviço.

## Referências

O estudo de [componentes fortemente conectados no NetworkX](https://networkx.org/documentation/stable/reference/algorithms/generated/networkx.algorithms.components.strongly_connected_components.html) orientou a definição dos grupos. A implementação local usa Kosaraju iterativo e inclui [testes](tests/test_nexo.py) para ciclos, impactos indiretos e uma cadeia com 1.501 módulos.
