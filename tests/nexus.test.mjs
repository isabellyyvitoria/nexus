import { createRequire } from "node:module";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const core = require("../script.js");

let total = 0;
function verifica(nome, fn) {
  fn();
  total += 1;
  console.log(`ok ${total} - ${nome}`);
}

// Gerador pseudoaleatório com semente, para o teste ser repetível.
function aleatorioComSemente(semente) {
  let s = semente;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

function ativoBase(extra = {}) {
  return {
    id: "teste", nome: "Ativo de Teste",
    base: { cpu: 40, memoria: 50, disco: 60, latencia: 30 },
    cpu: 40, memoria: 50, disco: 60, latencia: 30,
    minutosFora: 0, historico: [], incidente: null,
    ...extra,
  };
}

verifica("níveis de métrica respeitam atenção e crítico", () => {
  assert.equal(core.nivelMetrica("cpu", 50), "ok");
  assert.equal(core.nivelMetrica("cpu", 75), "atencao");
  assert.equal(core.nivelMetrica("cpu", 90), "critico");
  assert.equal(core.nivelMetrica("latencia", 119), "ok");
  assert.equal(core.nivelMetrica("latencia", 120), "atencao");
  assert.equal(core.nivelMetrica("latencia", 300), "critico");
});

verifica("status do ativo é o pior nível entre as métricas", () => {
  assert.equal(core.statusAtivo(ativoBase()), "ok");
  assert.equal(core.statusAtivo(ativoBase({ disco: 85 })), "atencao");
  assert.equal(core.statusAtivo(ativoBase({ disco: 85, cpu: 95 })), "critico");
});

verifica("disponibilidade calcula a janela de 24 h", () => {
  assert.equal(core.disponibilidade(0), 100);
  assert.equal(core.disponibilidade(1440), 0);
  assert.ok(Math.abs(core.disponibilidade(14.4) - 99) < 0.001);
  assert.equal(core.disponibilidade(99999), 0);
});

verifica("formatos de percentual e hora", () => {
  assert.equal(core.formatarPercentual(99.86), "99,9%");
  assert.equal(core.formatarHora(8 * 60 + 5), "08:05");
  assert.equal(core.formatarHora(23 * 60 + 59), "23:59");
  assert.equal(core.formatarHora(24 * 60 + 30), "00:30");
});

verifica("coleta mantém métricas dentro dos limites físicos", () => {
  const rand = aleatorioComSemente(42);
  const ativo = ativoBase();
  for (let i = 0; i < 500; i++) {
    core.coletar(ativo, rand);
    for (const m of ["cpu", "memoria", "disco"]) {
      assert.ok(ativo[m] >= 1 && ativo[m] <= 100, `${m} fora da faixa: ${ativo[m]}`);
    }
    assert.ok(ativo.latencia >= 2 && ativo.latencia <= 2000);
  }
  assert.equal(ativo.historico.length, 40);
});

verifica("ativo saudável não gera alerta nem perde disponibilidade", () => {
  const rand = aleatorioComSemente(7);
  const ativo = ativoBase();
  for (let i = 0; i < 60; i++) core.coletar(ativo, rand);
  assert.equal(ativo.minutosFora, 0);
  assert.deepEqual(core.gerarAlertas([ativo], [], 600), []);
});

verifica("incidente de disco gera alerta crítico e derruba disponibilidade", () => {
  const rand = aleatorioComSemente(11);
  const ativo = ativoBase({
    incidente: { valores: { cpu: 36, memoria: 55, disco: 94, latencia: 40 } },
  });
  for (let i = 0; i < 10; i++) core.coletar(ativo, rand);
  assert.equal(core.statusAtivo(ativo), "critico");
  assert.ok(ativo.minutosFora > 0);
  const alertas = core.gerarAlertas([ativo], [], 605);
  assert.ok(alertas.some((a) => a.chave === "teste:disco" && a.gravidade === "critico"));
});

verifica("alerta não duplica enquanto a métrica continua fora do limite", () => {
  const ativo = ativoBase({ cpu: 96 });
  const primeiros = core.gerarAlertas([ativo], [], 600);
  const segundos = core.gerarAlertas([ativo], primeiros, 601);
  assert.equal(primeiros.length, 1);
  assert.equal(segundos.length, 0);
});

verifica("alerta some quando a métrica volta ao normal", () => {
  const ativo = ativoBase({ cpu: 96 });
  const alertas = core.gerarAlertas([ativo], [], 600);
  ativo.cpu = 40;
  assert.deepEqual(core.limparAlertas([ativo], alertas), []);
});

verifica("depois de resolver, o ativo volta em direção à base", () => {
  const rand = aleatorioComSemente(99);
  const ativo = ativoBase({ cpu: 97, latencia: 430 });
  for (let i = 0; i < 30; i++) core.coletar(ativo, rand);
  assert.ok(ativo.cpu < 60, `CPU deveria cair, ficou ${ativo.cpu}`);
  assert.ok(ativo.latencia < 120, `latência deveria cair, ficou ${ativo.latencia}`);
});

verifica("decisão certa pontua mais na primeira tentativa", () => {
  const cenario = {
    correta: 1,
    opcoes: [
      { explicacao: "errada" }, { explicacao: "certa" }, { explicacao: "errada" },
    ],
  };
  assert.deepEqual(core.avaliarDecisao(cenario, 1, 0),
    { certa: true, pontos: 100, explicacao: "certa" });
  assert.equal(core.avaliarDecisao(cenario, 1, 1).pontos, 70);
  assert.equal(core.avaliarDecisao(cenario, 1, 5).pontos, 40);
  const errada = core.avaliarDecisao(cenario, 0, 0);
  assert.equal(errada.certa, false);
  assert.equal(errada.pontos, 0);
});

verifica("clamp e deriva respeitam os extremos", () => {
  assert.equal(core.clamp(150, 0, 100), 100);
  assert.equal(core.clamp(-5, 0, 100), 0);
  const meio = core.avancarMetrica(0, 100, 0, () => 0.5);
  assert.ok(meio > 0 && meio < 100);
});

console.log(`\n${total} verificações aprovadas.`);
