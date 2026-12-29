"use strict";
/* NEXUS Monitor — laboratório de monitoramento com ativos fictícios.
   A lógica pura fica em NexusCore para poder ser testada fora do navegador;
   a interface só desenha o estado e escuta os cliques. */

const NexusCore = (() => {
  // Limites por métrica: [atenção, crítico]. Latência é em ms, o resto em %.
  const LIMITES = {
    cpu: [75, 90],
    memoria: [80, 92],
    disco: [80, 90],
    latencia: [120, 300],
  };

  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

  function nivelMetrica(metrica, valor) {
    const [atencao, critico] = LIMITES[metrica];
    if (valor >= critico) return "critico";
    if (valor >= atencao) return "atencao";
    return "ok";
  }

  // Status do ativo é o pior nível entre as métricas dele.
  function statusAtivo(ativo) {
    const niveis = ["cpu", "memoria", "disco", "latencia"].map((m) =>
      nivelMetrica(m, ativo[m])
    );
    if (niveis.includes("critico")) return "critico";
    if (niveis.includes("atencao")) return "atencao";
    return "ok";
  }

  // Disponibilidade cai conforme o tempo fora do ar dentro da janela de 24 h.
  function disponibilidade(minutosFora, janelaMinutos = 1440) {
    if (janelaMinutos <= 0) return 0;
    return clamp(100 * (1 - minutosFora / janelaMinutos), 0, 100);
  }

  function formatarPercentual(v) {
    return v.toFixed(1).replace(".", ",") + "%";
  }

  function formatarHora(minutos) {
    const h = String(Math.floor(minutos / 60) % 24).padStart(2, "0");
    const m = String(minutos % 60).padStart(2, "0");
    return `${h}:${m}`;
  }

  // Um ciclo de coleta: cada métrica anda um pouco em direção à sua base,
  // com ruído. Ativo em incidente é puxado para o valor do cenário.
  function avancarMetrica(atual, base, ruido, aleatorio) {
    const deriva = (base - atual) * 0.18;
    return atual + deriva + (aleatorio() * 2 - 1) * ruido;
  }

  function coletar(ativo, aleatorio = Math.random) {
    const alvo = ativo.incidente ? ativo.incidente.valores : ativo.base;
    const forca = ativo.incidente ? 0.45 : 0.18;
    const passo = (atual, destino, ruido) =>
      atual + (destino - atual) * forca + (aleatorio() * 2 - 1) * ruido;
    ativo.cpu = clamp(passo(ativo.cpu, alvo.cpu, 3), 1, 100);
    ativo.memoria = clamp(passo(ativo.memoria, alvo.memoria, 2), 1, 100);
    // Disco quase não varia sozinho; só o incidente mexe nele de verdade.
    ativo.disco = clamp(passo(ativo.disco, alvo.disco, 0.15), 1, 100);
    ativo.latencia = clamp(passo(ativo.latencia, alvo.latencia, 9), 2, 2000);
    if (statusAtivo(ativo) === "critico") ativo.minutosFora += 1;
    ativo.historico.push({
      cpu: ativo.cpu, memoria: ativo.memoria,
      disco: ativo.disco, latencia: ativo.latencia,
    });
    if (ativo.historico.length > 40) ativo.historico.shift();
    return ativo;
  }

  // Gera alertas a partir das métricas fora do limite, sem duplicar o que já está ativo.
  function gerarAlertas(ativos, alertasAtivos, horaMinutos) {
    const novos = [];
    const rotulos = { cpu: "CPU", memoria: "Memória", disco: "Disco", latencia: "Latência" };
    for (const ativo of ativos) {
      for (const metrica of Object.keys(LIMITES)) {
        const nivel = nivelMetrica(metrica, ativo[metrica]);
        if (nivel === "ok") continue;
        const chave = `${ativo.id}:${metrica}`;
        if (alertasAtivos.some((a) => a.chave === chave)) continue;
        const unidade = metrica === "latencia" ? " ms" : "%";
        novos.push({
          chave,
          ativoId: ativo.id,
          gravidade: nivel === "critico" ? "critico" : "medio",
          titulo: `${rotulos[metrica]} ${nivel === "critico" ? "crítica" : "alta"} em ${ativo.nome}`,
          detalhe: `${rotulos[metrica]} em ${Math.round(ativo[metrica])}${unidade} (limite ${LIMITES[metrica][nivel === "critico" ? 1 : 0]}${unidade}).`,
          hora: horaMinutos,
        });
      }
    }
    return novos;
  }

  // Remove alertas cuja métrica voltou ao normal.
  function limparAlertas(ativos, alertas) {
    return alertas.filter((alerta) => {
      const ativo = ativos.find((a) => a.id === alerta.ativoId);
      if (!ativo) return false;
      const metrica = alerta.chave.split(":")[1];
      return nivelMetrica(metrica, ativo[metrica]) !== "ok";
    });
  }

  // Pontuação da decisão: acertar de primeira vale mais; errar não encerra o incidente.
  function avaliarDecisao(cenario, indiceOpcao, tentativas) {
    const certa = indiceOpcao === cenario.correta;
    return {
      certa,
      pontos: certa ? Math.max(40, 100 - tentativas * 30) : 0,
      explicacao: cenario.opcoes[indiceOpcao].explicacao,
    };
  }

  return {
    LIMITES, clamp, nivelMetrica, statusAtivo, disponibilidade,
    formatarPercentual, formatarHora, avancarMetrica, coletar,
    gerarAlertas, limparAlertas, avaliarDecisao,
  };
})();

if (typeof module !== "undefined" && module.exports) {
  module.exports = NexusCore;
}

/* ---------------- Interface (só roda no navegador) ---------------- */
if (typeof document !== "undefined") {
  const { statusAtivo, disponibilidade, formatarPercentual, formatarHora,
    coletar, gerarAlertas, limparAlertas, avaliarDecisao, nivelMetrica } = NexusCore;

  const ativos = [
    { id: "web", nome: "Servidor Web", tipo: "Servidor · Apache", base: { cpu: 42, memoria: 58, disco: 61, latencia: 38 } },
    { id: "arquivos", nome: "Servidor de Arquivos", tipo: "Servidor · SAMBA", base: { cpu: 28, memoria: 47, disco: 72, latencia: 24 } },
    { id: "banco", nome: "Banco de Dados", tipo: "Banco · SQL", base: { cpu: 55, memoria: 68, disco: 54, latencia: 18 } },
    { id: "firewall", nome: "Firewall", tipo: "Rede · pfSense", base: { cpu: 34, memoria: 44, disco: 39, latencia: 12 } },
    { id: "site", nome: "Site Institucional", tipo: "Site · HTTPS", base: { cpu: 22, memoria: 36, disco: 30, latencia: 64 } },
    { id: "link", nome: "Link de Internet", tipo: "Rede · WAN", base: { cpu: 18, memoria: 30, disco: 12, latencia: 28 } },
  ].map((a) => ({
    ...a,
    cpu: a.base.cpu, memoria: a.base.memoria, disco: a.base.disco, latencia: a.base.latencia,
    minutosFora: 2, historico: [], incidente: null,
  }));

  const cenarios = [
    {
      id: "disco", ativoId: "arquivos", titulo: "Disco enchendo",
      resumo: "O servidor de arquivos passou de 90% de disco.",
      contexto: "O alerta mostra disco em 94% no Servidor de Arquivos e subindo. Usuários ainda acessam as pastas, mas gravações novas podem falhar.",
      valores: { cpu: 36, memoria: 55, disco: 94, latencia: 40 },
      correta: 0,
      opcoes: [
        { texto: "Identificar o que está ocupando o disco (logs, backups antigos, pastas) antes de apagar qualquer coisa.", explicacao: "Isso. Primeiro descobrir a causa: apagar sem olhar pode remover arquivo importante e o problema volta." },
        { texto: "Apagar as pastas mais antigas dos usuários para liberar espaço rápido.", explicacao: "Arriscado: você pode apagar trabalho de alguém sem saber. Primeiro identifique o que ocupa o disco." },
        { texto: "Reiniciar o servidor para o disco voltar ao normal.", explicacao: "Reiniciar não libera disco. O espaço continua ocupado e o alerta volta em minutos." },
      ],
    },
    {
      id: "latencia", ativoId: "link", titulo: "Latência alta no link",
      resumo: "A internet da empresa ficou lenta de repente.",
      contexto: "A latência do Link de Internet saltou para mais de 400 ms. O firewall está normal e ninguém relatou queda total, só lentidão.",
      valores: { cpu: 46, memoria: 52, disco: 12, latencia: 430 },
      correta: 1,
      opcoes: [
        { texto: "Trocar o cabo de rede do firewall imediatamente.", explicacao: "Sem evidência de falha física, trocar cabo é chute. Primeiro meça onde está o gargalo." },
        { texto: "Verificar o consumo de banda e quem ou o que está saturando o link.", explicacao: "Isso. Latência alta com link no ar costuma ser saturação: um backup, download ou transmissão consumindo a banda." },
        { texto: "Desligar o monitoramento para parar de gerar alerta.", explicacao: "Esconder o alerta não resolve a lentidão e ainda tira sua visibilidade do problema." },
      ],
    },
    {
      id: "banco", ativoId: "banco", titulo: "Banco sobrecarregado",
      resumo: "CPU do banco de dados travada acima de 95%.",
      contexto: "O Banco de Dados está com CPU em 97% e as consultas do sistema ficaram lentas. A memória está alta, mas dentro do limite.",
      valores: { cpu: 97, memoria: 84, disco: 56, latencia: 210 },
      correta: 2,
      opcoes: [
        { texto: "Reiniciar o banco de dados no meio do expediente.", explicacao: "Reiniciar derruba todo mundo e pode corromper transações em andamento. É o último recurso, não o primeiro." },
        { texto: "Aumentar a memória do servidor na hora, sem investigar.", explicacao: "Comprar recurso sem saber a causa pode não resolver: o gargalo aqui é CPU, não memória." },
        { texto: "Identificar as consultas mais pesadas em execução e quem as disparou.", explicacao: "Isso. Uma consulta mal feita ou um relatório pesado costuma explicar CPU travada; achando a consulta, dá para tratar a causa." },
      ],
    },
    {
      id: "site", ativoId: "site", titulo: "Site fora do ar",
      resumo: "O site institucional parou de responder.",
      contexto: "O Site Institucional não responde e a latência estourou. O Servidor Web interno está normal, o que sugere problema no caminho até o site.",
      valores: { cpu: 88, memoria: 70, disco: 30, latencia: 1500 },
      correta: 0,
      opcoes: [
        { texto: "Testar resolução de nome (DNS) e conectividade até o site, camada por camada.", explicacao: "Isso. Com o servidor interno normal, o problema pode estar em DNS, rota ou no provedor. Testar por camadas mostra onde quebra." },
        { texto: "Refazer o site inteiro em outra plataforma.", explicacao: "Refazer o site por uma queda é desproporcional e não diagnostica nada. Primeiro ache onde a conexão quebra." },
        { texto: "Esperar algumas horas para ver se volta sozinho, sem registrar nada.", explicacao: "Esperar sem registrar perde o histórico do incidente e ninguém sabe quando começou nem o que foi feito." },
      ],
    },
  ];

  const estado = {
    minutos: 8 * 60, pausado: false, alertas: [], selecionado: "web",
    resolvidos: new Set(), pontos: 0, cenarioAtivo: null, tentativas: 0,
  };

  const $ = (id) => document.getElementById(id);
  const rotuloStatus = { ok: "Operacional", atencao: "Atenção", critico: "Crítico" };

  function sparkline(ativo) {
    const dados = ativo.historico.map((h) => h.cpu);
    if (dados.length < 2) return "";
    const max = 100, w = 260, h = 44;
    const pontos = dados.map((v, i) =>
      `${(i / (dados.length - 1)) * w},${h - (v / max) * (h - 6) - 3}`).join(" ");
    const cor = { ok: "var(--ok)", atencao: "var(--atencao)", critico: "var(--critico)" }[statusAtivo(ativo)];
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
      <polyline points="${pontos}" fill="none" stroke="${cor}" stroke-width="2.5" stroke-linejoin="round"/></svg>`;
  }

  function barra(rotulo, metrica, valor, unidade) {
    const nivel = nivelMetrica(metrica, valor);
    const largura = metrica === "latencia" ? Math.min(100, valor / 6) : valor;
    return `<div class="metrica"><small>${rotulo}<b>${Math.round(valor)}${unidade}</b></small>
      <div class="barra"><i class="${nivel === "ok" ? "" : nivel}" style="width:${largura}%"></i></div></div>`;
  }

  function desenharAtivos() {
    $("grade-ativos").innerHTML = ativos.map((a) => {
      const status = statusAtivo(a);
      return `<button type="button" class="ativo ${estado.selecionado === a.id ? "selecionado" : ""}"
        data-ativo="${a.id}" aria-pressed="${estado.selecionado === a.id}"
        aria-label="${a.nome}, status ${rotuloStatus[status]}">
        <span class="ativo-topo"><span><h3>${a.nome}</h3><span class="tipo">${a.tipo}</span></span>
        <span class="selo ${status}">${rotuloStatus[status]}</span></span>
        ${sparkline(a)}
        <span class="metricas">
          ${barra("CPU", "cpu", a.cpu, "%")}
          ${barra("Memória", "memoria", a.memoria, "%")}
          ${barra("Disco", "disco", a.disco, "%")}
          ${barra("Latência", "latencia", a.latencia, " ms")}
        </span>
        <span class="ativo-rodape"><span>Disponibilidade ${formatarPercentual(disponibilidade(a.minutosFora))}</span>
        <span>${a.incidente ? "incidente ativo" : "sem incidente"}</span></span>
      </button>`;
    }).join("");
    document.querySelectorAll("[data-ativo]").forEach((el) =>
      el.addEventListener("click", () => { estado.selecionado = el.dataset.ativo; desenharTudo(); }));
  }

  function desenharAlertas() {
    const filtro = $("filtro-alertas").value;
    const visiveis = estado.alertas.filter((a) => filtro === "todos" || a.gravidade === filtro);
    $("lista-alertas").innerHTML = visiveis.map((a) => `
      <li class="alerta ${a.gravidade}">
        <div><strong>${a.titulo}</strong><span>${a.detalhe}</span></div>
        <time>${formatarHora(a.hora)}</time>
      </li>`).join("");
    $("alertas-vazio").hidden = visiveis.length > 0;
    $("alertas-vazio").textContent = estado.alertas.length
      ? "Nenhum alerta com essa gravidade no momento."
      : "Nenhum alerta ativo. A infraestrutura está estável.";
  }

  function desenharCenarios() {
    $("grade-cenarios").innerHTML = cenarios.map((c) => {
      const feito = estado.resolvidos.has(c.id);
      const ativo = estado.cenarioAtivo && estado.cenarioAtivo.id === c.id;
      return `<button type="button" class="cenario" data-cenario="${c.id}" ${feito || ativo ? "disabled" : ""}>
        <strong>${c.titulo}</strong>
        <span>${feito ? '<span class="feito">Resolvido ✓</span>' : ativo ? "Incidente em andamento…" : c.resumo}</span>
      </button>`;
    }).join("");
    document.querySelectorAll("[data-cenario]").forEach((el) =>
      el.addEventListener("click", () => iniciarCenario(el.dataset.cenario)));
  }

  function iniciarCenario(id) {
    const cenario = cenarios.find((c) => c.id === id);
    const ativo = ativos.find((a) => a.id === cenario.ativoId);
    ativo.incidente = { valores: cenario.valores };
    estado.cenarioAtivo = cenario;
    estado.tentativas = 0;
    estado.selecionado = ativo.id;
    // Aplica o impacto na hora para o painel reagir ao clique.
    for (let i = 0; i < 4; i++) coletar(ativo);
    estado.alertas = limparAlertas(ativos, estado.alertas)
      .concat(gerarAlertas(ativos, estado.alertas, estado.minutos));
    $("decisao").hidden = false;
    $("decisao-titulo").textContent = cenario.titulo;
    $("decisao-contexto").textContent = cenario.contexto;
    $("decisao-feedback").hidden = true;
    $("decisao-opcoes").innerHTML = cenario.opcoes.map((o, i) =>
      `<button type="button" class="opcao" data-opcao="${i}">${o.texto}</button>`).join("");
    document.querySelectorAll("[data-opcao]").forEach((el) =>
      el.addEventListener("click", () => responder(Number(el.dataset.opcao), el)));
    desenharTudo();
    if ($("decisao").scrollIntoView) {
      $("decisao").scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function responder(indice, elemento) {
    const cenario = estado.cenarioAtivo;
    if (!cenario) return;
    const resultado = avaliarDecisao(cenario, indice, estado.tentativas);
    const feedback = $("decisao-feedback");
    feedback.hidden = false;
    if (resultado.certa) {
      elemento.classList.add("certa");
      document.querySelectorAll("[data-opcao]").forEach((el) => { el.disabled = true; });
      const ativo = ativos.find((a) => a.id === cenario.ativoId);
      ativo.incidente = null;
      estado.resolvidos.add(cenario.id);
      estado.pontos += resultado.pontos;
      estado.cenarioAtivo = null;
      feedback.textContent = `${resultado.explicacao} Incidente resolvido: +${resultado.pontos} pontos. O ativo volta ao normal nos próximos ciclos.`;
    } else {
      elemento.classList.add("errada");
      elemento.disabled = true;
      estado.tentativas += 1;
      feedback.textContent = `${resultado.explicacao} Tente outra ação — o incidente continua ativo.`;
    }
    desenharTudo();
  }

  function desenharDetalhe() {
    const a = ativos.find((x) => x.id === estado.selecionado);
    $("detalhe-subtitulo").textContent = `${a.nome} · ${a.tipo} · status ${rotuloStatus[statusAtivo(a)]}`;
    const series = [
      { chave: "cpu", rotulo: "CPU", cor: "#22c3d6" },
      { chave: "memoria", rotulo: "Memória", cor: "#7c6cf0" },
      { chave: "disco", rotulo: "Disco", cor: "#f5a623" },
    ];
    const w = 640, h = 190;
    const linhas = series.map((s) => {
      const dados = a.historico.map((p) => p[s.chave]);
      if (dados.length < 2) return "";
      const pontos = dados.map((v, i) =>
        `${(i / (dados.length - 1)) * (w - 16) + 8},${h - 14 - (v / 100) * (h - 34)}`).join(" ");
      return `<polyline points="${pontos}" fill="none" stroke="${s.cor}" stroke-width="2.5" stroke-linejoin="round"/>`;
    }).join("");
    $("detalhe").innerHTML = `
      <div class="detalhe-numeros">
        <div><small>CPU</small><strong>${Math.round(a.cpu)}%</strong></div>
        <div><small>Memória</small><strong>${Math.round(a.memoria)}%</strong></div>
        <div><small>Disco</small><strong>${Math.round(a.disco)}%</strong></div>
        <div><small>Latência</small><strong>${Math.round(a.latencia)} ms</strong></div>
        <div><small>Disponibilidade 24 h</small><strong>${formatarPercentual(disponibilidade(a.minutosFora))}</strong></div>
      </div>
      <div>
        <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Histórico de CPU, memória e disco de ${a.nome}">
          <line x1="8" y1="${h - 14 - 0.9 * (h - 34)}" x2="${w - 8}" y2="${h - 14 - 0.9 * (h - 34)}"
            stroke="var(--critico)" stroke-dasharray="5 5" stroke-width="1"/>
          ${linhas}
        </svg>
        <div class="legenda">
          ${series.map((s) => `<span><i style="background:${s.cor}"></i>${s.rotulo}</span>`).join("")}
          <span><i style="background:var(--critico)"></i>limite crítico (90%)</span>
        </div>
      </div>`;
  }

  function desenharResumo() {
    const status = ativos.map(statusAtivo);
    const geral = status.includes("critico") ? "critico" : status.includes("atencao") ? "atencao" : "ok";
    const el = $("kpi-status");
    el.textContent = rotuloStatus[geral];
    el.className = `status-${geral}`;
    const afetados = status.filter((s) => s !== "ok").length;
    $("kpi-status-detalhe").textContent = afetados
      ? `${afetados} ativo(s) pedindo atenção`
      : "Todos os ativos respondendo";
    const media = ativos.reduce((soma, a) => soma + disponibilidade(a.minutosFora), 0) / ativos.length;
    $("kpi-disponibilidade").textContent = formatarPercentual(media);
    $("kpi-alertas").textContent = estado.alertas.length;
    const criticos = estado.alertas.filter((a) => a.gravidade === "critico").length;
    $("kpi-alertas-detalhe").textContent = estado.alertas.length
      ? `${criticos} crítico(s) agora`
      : "nenhum alerta no momento";
    $("kpi-resolvidos").textContent = `${estado.resolvidos.size}/${cenarios.length}`;
    $("kpi-pontos").textContent = `${estado.pontos} pontos de operação`;
    $("relogio").textContent = formatarHora(estado.minutos);
  }

  function desenharTudo() {
    desenharResumo();
    desenharAtivos();
    desenharAlertas();
    desenharCenarios();
    desenharDetalhe();
  }

  function ciclo() {
    if (estado.pausado) return;
    estado.minutos += 1;
    ativos.forEach((a) => coletar(a));
    estado.alertas = limparAlertas(ativos, estado.alertas);
    estado.alertas = estado.alertas.concat(gerarAlertas(ativos, estado.alertas, estado.minutos));
    desenharTudo();
  }

  // Histórico inicial para os gráficos já nascerem com forma.
  ativos.forEach((a) => { for (let i = 0; i < 24; i++) coletar(a); });
  desenharTudo();
  setInterval(ciclo, 2000);

  $("btn-pausar").addEventListener("click", (e) => {
    estado.pausado = !estado.pausado;
    e.currentTarget.textContent = estado.pausado ? "Retomar" : "Pausar";
    e.currentTarget.setAttribute("aria-pressed", String(estado.pausado));
  });
  $("btn-tema").addEventListener("click", (e) => {
    const claro = document.body.classList.toggle("claro");
    e.currentTarget.textContent = claro ? "Tema escuro" : "Tema claro";
    e.currentTarget.setAttribute("aria-pressed", String(claro));
  });
  $("filtro-alertas").addEventListener("change", desenharAlertas);
}
