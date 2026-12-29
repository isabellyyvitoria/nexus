# NEXUS Monitor

![Prévia do NEXUS Monitor](assets/previa.svg)

Laboratório interativo de monitoramento de infraestrutura, com servidores, site, rede e banco de dados fictícios, indicadores de desempenho, alertas por limite e incidentes simulados com decisões do operador.

O NEXUS Monitor é um projeto independente de portfólio, criado para praticar conceitos de monitoramento, disponibilidade e resposta a incidentes sem depender de um ambiente real.

## Demonstração

**[▶ Acessar o NEXUS Monitor](https://isabellyyvitoria.github.io/nexus/)**

## 01. Sobre o projeto

Quem trabalha com infraestrutura precisa enxergar o ambiente antes que o problema chegue ao usuário: um disco enchendo, a latência subindo, um banco sobrecarregado. Ferramentas profissionais de monitoramento fazem isso coletando métricas, comparando com limites e gerando alertas.

Este projeto reproduz esse ciclo em escala de laboratório: seis ativos fictícios geram métricas a cada ciclo, os limites geram alertas com gravidade e horário, e quatro cenários de incidente pedem uma decisão de primeira ação, com explicação do porquê.

Ele fecha uma sequência de projetos de operação de TI:

- **Monte sua rede** — configura a infraestrutura.
- **Ping** — diagnostica a conectividade.
- **Você é o Suporte?** — atende aos chamados.
- **NEXUS Monitor** — acompanha a infraestrutura funcionando.

## 02. Funcionalidades

- **Seis ativos monitorados**: Servidor Web, Servidor de Arquivos, Banco de Dados, Firewall, Site Institucional e Link de Internet.
- **Métricas por ativo**: CPU, memória, disco e latência, com barras coloridas conforme o limite.
- **Disponibilidade**: calculada sobre uma janela simulada de 24 horas, caindo enquanto o ativo está em estado crítico.
- **Alertas por limite**: gerados automaticamente quando uma métrica cruza o limite de atenção ou o crítico, sem duplicar enquanto o problema continua, e removidos quando a métrica volta ao normal.
- **Filtro de alertas** por gravidade: críticos, altos e médios.
- **Quatro cenários de incidente**: disco enchendo, latência alta no link, banco sobrecarregado e site fora do ar.
- **Decisões interativas**: cada incidente tem três opções de primeira ação, com explicação para cada escolha; acertar de primeira vale mais pontos.
- **Detalhe do ativo**: histórico gráfico de CPU, memória e disco, com a linha do limite crítico.
- **Simulação controlável**: relógio próprio, botão de pausar/retomar e tema claro/escuro.
- **Responsivo**: grade adaptada para celular, alvos de toque de no mínimo 44 px e suporte a `prefers-reduced-motion`.

## 03. Como funciona

A cada ciclo de coleta (2 segundos), cada métrica anda em direção ao seu valor base com um ruído controlado, imitando a variação natural de um ambiente real. Quando um incidente é disparado, as métricas do ativo passam a ser puxadas para os valores do cenário — por exemplo, disco em 94% no servidor de arquivos — até o operador escolher a ação correta. Depois da resolução, o ativo volta gradualmente ao normal, como aconteceria após a correção.

Limites usados no laboratório:

| Métrica | Atenção | Crítico |
| --- | --- | --- |
| CPU | 75% | 90% |
| Memória | 80% | 92% |
| Disco | 80% | 90% |
| Latência | 120 ms | 300 ms |

O status de cada ativo é o pior nível entre as suas métricas, e o status geral do painel é o pior status entre os ativos.

## 04. Arquitetura

O projeto é uma aplicação estática, sem dependências e sem etapa de build, pronta para o GitHub Pages:

| Arquivo | Responsabilidade |
| --- | --- |
| `index.html` | Estrutura e conteúdo da interface |
| `style.css` | Identidade visual, temas claro/escuro e responsividade |
| `script.js` | Núcleo de regras (`NexusCore`) e interface |
| `assets/previa.svg` | Faixa de apresentação do projeto |
| `tests/nexus.test.mjs` | Testes automatizados do núcleo de regras |
| `README.md` | Documentação do projeto |

A lógica pura — limites, status, disponibilidade, coleta simulada, geração e limpeza de alertas e pontuação das decisões — fica isolada em `NexusCore`, sem depender do navegador. A interface apenas desenha o estado e escuta os cliques. Essa separação permite testar as regras diretamente com Node.js, sem simular a página.

## 05. Tecnologias utilizadas

| Tecnologia | Aplicação |
| --- | --- |
| HTML5 | Estrutura semântica da interface |
| CSS3 | Identidade visual própria, temas e responsividade |
| JavaScript | Simulação de coleta, alertas, incidentes e gráficos em SVG |
| Node.js | Execução dos testes automatizados |
| Git / GitHub | Controle de versão e organização do código |

Os gráficos são desenhados em SVG gerado pelo próprio JavaScript, sem biblioteca externa.

## 06. Testes

Os testes automatizados cobrem o núcleo de regras e foram executados com sucesso:

```
node tests/nexus.test.mjs
12 verificações aprovadas.
```

Entre os cenários verificados: limites de atenção e crítico, status pelo pior nível, cálculo de disponibilidade, métricas sempre dentro da faixa física, ativo saudável sem alertas, incidente gerando alerta crítico e derrubando a disponibilidade, alerta sem duplicação, limpeza de alerta ao normalizar, retorno do ativo à base após a resolução e pontuação das decisões por tentativa.

## 07. Limitações

- Todos os ativos e valores são fictícios, gerados no navegador. Nenhum dado real é coletado e não há integração com servidores, agentes ou APIs.
- A coleta é uma simulação com ruído controlado; ela imita o comportamento de um ambiente, mas não reproduz padrões reais de carga.
- Os limites são valores de laboratório, escolhidos para fins de estudo. Em um ambiente real, limites dependem do serviço, do horário e do histórico de cada ativo.
- Não há persistência: ao recarregar a página, a simulação recomeça.
- O projeto não substitui ferramentas profissionais de monitoramento nem deve ser usado para acompanhar infraestrutura real.

## 08. Minha participação

O projeto foi desenvolvido a partir da minha formação técnica em Redes de Computadores e da experiência de acompanhar infraestrutura em laboratório, com conceitos de monitoramento, disponibilidade e resposta a incidentes.

Minha participação envolveu a definição dos ativos e das métricas, os limites de alerta, os cenários de incidente e as decisões esperadas de um operador, além da identidade visual e da experiência de utilização.

## 09. Sobre a desenvolvedora

**Isabelly Santos**

Técnica em Redes de Computadores e fundadora do TIABC Vagas, com interesse em infraestrutura, Segurança da Informação, Cloud Computing e Ciência de Dados.

## 10. Acesso ao projeto

- Repositório: https://github.com/isabellyyvitoria/nexus
- Demonstração: https://isabellyyvitoria.github.io/nexus/

---

Projeto independente desenvolvido por Isabelly Santos.
