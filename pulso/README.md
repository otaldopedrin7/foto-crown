# Pulso

Detector de anomalias multivariadas com **Isolation Forest em JavaScript**, executável no terminal e no navegador. A mesma entrada e a mesma semente produzem os mesmos resultados nas duas interfaces.

Uma alteração moderada de latência pode coincidir com aumento de CPU e erros. O Pulso avalia as três colunas em conjunto e permite ajustar o limiar sem treinar o modelo novamente.

## Reproduzir

Use Node.js 22 ou superior para a linha de comando. Não há dependências externas.

```sh
node cli.js --demo
node cli.js public/exemplo.csv 0.65
node cli.js public/exemplo.csv 0.65 --csv > resultado.csv
npm test
```

Para usar o painel, sirva a pasta pública com qualquer servidor estático. Com Python instalado, execute `python3 -m http.server 8000 --bind 127.0.0.1 --directory public` e abra [127.0.0.1:8000](http://127.0.0.1:8000).

## Experimento reproduzível

1. No cenário **Instabilidade da API**, confira o minuto 152. A latência simulada chega a 751 ms.
2. Mantenha o limiar em 0,65 e compare com **Operação normal**. O exemplo de controle não gera alertas nesse limite.
3. Diminua o limiar e observe o efeito nos falsos positivos. Exporte a série com o score de cada amostra.

O [CSV de exemplo](public/exemplo.csv) tem 184 linhas de dados. As primeiras 64 formam a referência, as demais 120 são avaliadas. Aceita-se um CSV numérico simples com ponto decimal, entre 66 e 5.000 linhas, até 1 MB e minutos estritamente crescentes. O cabeçalho é `minuto,p95_ms,erros_pct,cpu_pct`. As colunas de porcentagem vão de 0 a 100.

## Decisões de implementação

- O [motor](public/forest.js) gera 128 árvores com cortes aleatórios e semente fixa. Calcula a profundidade média normalizada e corrige folhas com mais de uma amostra por meio de uma soma harmônica.
- O [processamento](public/metrics.js) separa a referência das amostras de análise antes do treino. Só agrupa pontos consecutivos acima ou iguais ao limiar que estejam separados por um minuto.
- Os [testes](tests/detector.test.js) cobrem determinismo, referência constante, separação temporal, lacunas e paridade com a CLI.

Um score alto sinaliza uma observação incomum. Ele não é uma probabilidade de falha. O painel destaca amostras; uma mesma ocorrência pode resultar em várias janelas. As séries são sintéticas e os limites devem ser calibrados para cada serviço. A ordem das amostras é usada na visualização, e o modelo não aprende sazonalidade.

## Referências

Consultei a [implementação de referência do scikit-learn](https://github.com/scikit-learn/scikit-learn/blob/main/sklearn/ensemble/_iforest.py) e o [guia de detecção de anomalias](https://scikit-learn.org/stable/modules/outlier_detection.html). Este motor é independente e não promete equivalência numérica com o scikit-learn.
