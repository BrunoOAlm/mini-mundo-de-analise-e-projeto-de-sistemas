// Reservas, ocupação e pagamento simulado no servidor (RF05, RF45, RF50, RF78–RF81, RN02, RN03, RNF34, RNF35).
// O catálogo e as regras de preço/habilitação vêm do mesmo dados.js + nucleo.js do site (FC).
import { gravarCnh } from "./contas.mjs";
import { gravarRecursos, erroConcorrencia } from "./recursos.mjs";
import { registrarConfirmacao } from "./comunicacoes.mjs";

function iso(d) { return new Date(d).toISOString(); }

// O servidor não usa as reservas de demonstração do navegador: começa vazio e só recebe, a cada cálculo,
// o que importa do banco (usos de cupom e locações válidas do cliente).
export function prepararFC(FC) {
  FC.db.reservas = []; FC.db.agenda = []; FC.db.reservasAcessorios = [];
  FC._usosBase = {}; FC.db.cupons.forEach((c) => { FC._usosBase[c.codigo] = c.usos; });
}

function linhaParaReserva(l, eventos, agora, pagamentos = [], reembolsos = []) {
  // reserva não paga cujo bloqueio venceu aparece como expirada (o carro já foi liberado)
  const expirada = l.estado === "aguardando_pagamento" && l.bloqueio_expira && agora && l.bloqueio_expira <= iso(agora);
  const sel = JSON.parse(l.sel_json || "{}"), dados = JSON.parse(l.dados_json || "{}");
  return {
    ...sel, ...dados, clienteId: l.cliente_id, canal: sel.canal || "site", revisao: l.revisao || 0,
    pagamentos: pagamentos.map(p => ({ id: p.id_evento, idEvento: p.id_evento, metodo: p.metodo, parcelas: p.parcelas, valor: p.valor, resultado: p.resultado, data: p.criado_em, tipo: "locação" })),
    reembolsos: reembolsos.map(p => ({ id: p.id, valor: p.valor, motivo: p.motivo, data: p.criado_em, status: "processado (simulado)" })),
    configVersao: dados.configVersao || sel.configVersao || 1, configSnapshot: sel.configSnapshot || dados.configSnapshot,
    condutores: sel.condutores || [], protecoes: sel.protecoes || [], acessorios: sel.acessorios || [],
    despesas: dados.despesas || [], infracoes: dados.infracoes || [], sinistros: dados.sinistros || [],
    codigo: l.codigo, veiculoId: l.veiculo_id, motorista: l.motorista_id, lojaRetirada: l.loja_retirada, lojaDevolucao: l.loja_devolucao,
    inicio: l.inicio, fim: l.fim, estado: expirada ? "expirada" : l.estado, pagamento: l.pagamento, metodo: l.metodo, parcelas: l.parcelas,
    preco: JSON.parse(l.preco_json), tarifaVersao: l.tarifa_versao, bloqueioExpira: l.bloqueio_expira, criadoEm: l.criado_em,
    eventos: (eventos || []).map((e) => ({ data: e.data, autor: e.autor, evento: e.texto }))
  };
}

export async function ocupados(ctx, inicio, fim) {
  const { results } = await ctx.db.prepare("SELECT recurso, inicio, fim FROM ocupacao WHERE recurso LIKE 'V:%' AND inicio < ? AND fim > ? AND (expira_em IS NULL OR expira_em > ?)")
    .bind(iso(fim), iso(inicio), iso(ctx.agora())).all();
  return results.map((o) => ({ veiculoId: o.recurso.slice(2), inicio: o.inicio, fim: o.fim }));
}

async function precoNoServidor(ctx, cliente, s) {
  const FC = ctx.FC;
  // usos de cupom e "primeira locação" vêm do banco; o cálculo é síncrono, sem intercalar com outras requisições
  // só conta uso de reserva viva: cancelada ou bloqueio vencido sem pagamento devolve a cota do cupom
  const usos = (await ctx.db.prepare("SELECT u.codigo, COUNT(*) AS n FROM cupons_uso u JOIN reservas r ON r.codigo = u.reserva_codigo WHERE r.estado <> 'cancelada' AND NOT (r.pagamento <> 'aprovado' AND r.bloqueio_expira <= ?) GROUP BY u.codigo").bind(iso(ctx.agora())).all()).results;
  const validas = (await ctx.db.prepare("SELECT estado FROM reservas WHERE cliente_id = ? AND estado IN ('encerrada', 'em_andamento')").bind(cliente.id).all()).results;
  FC.db.cupons.forEach((c) => { const u = usos.find((x) => x.codigo === c.codigo); c.usos = (FC._usosBase[c.codigo] || 0) + (u ? u.n : 0); });
  FC.db.reservas = validas.map((r) => ({ clienteId: cliente.id, estado: r.estado }));
  try {
    if (s.cupom) { const cv = FC.cupomValido(s.cupom, s, cliente.id); if (cv && cv.erro) return { erro: cv.erro, campos: { cupom: cv.erro } }; }
    return { preco: FC.calcularPreco(s, { clienteId: cliente.id }) };
  } finally { FC.db.reservas = []; }
}

// só os campos que a regra usa, com tipos e tamanhos limitados; status sempre pendente (conferência é da empresa)
const CATEGORIAS = ["A", "B", "AB", "C", "D", "E", "AC", "AD", "AE", "ACC"];
export function limparCnh(c) {
  if (!c || typeof c !== "object") return null;
  const validade = new Date(c.validade);
  return {
    numero: String(c.numero || "").replace(/[^0-9A-Za-z-]/g, "").slice(0, 20),
    categoria: CATEGORIAS.indexOf(String(c.categoria || "").toUpperCase()) >= 0 ? String(c.categoria).toUpperCase() : "",
    validade: isNaN(validade) || validade.getUTCFullYear() < 1900 || validade.getUTCFullYear() > 2100 ? "" : validade.toISOString().slice(0, 10),
    restricoes: Array.isArray(c.restricoes) ? c.restricoes.slice(0, 5).map((x) => String(x).slice(0, 60)) : [],
    status: "pendente",
    ...(c.arquivo && /\.(pdf|jpe?g|png)$/i.test(String(c.arquivo.nome)) && Number(c.arquivo.tamanho)>0 && Number(c.arquivo.tamanho)<=5*1024*1024 ? {arquivo:{nome:String(c.arquivo.nome).slice(0,150),tipo:String(c.arquivo.tipo||"").slice(0,60),tamanho:Number(c.arquivo.tamanho),armazenamento:"metadados (simulado)"}} : {})
  };
}

export function cobrancasDoPlano(preco, inicio, criacao) {
  const n = preco.semanal?.semanas || 0;
  if (!n) return [];
  const total = Math.round(preco.total * 100), primeira = Math.round(preco.agora * 100);
  const restante = total - primeira, base = n > 1 ? Math.floor(restante / (n - 1)) : 0;
  return Array.from({ length: n }, (_, i) => ({
    semana: i + 1,
    inicio: iso(new Date(inicio).getTime() + i * 7 * 86400000),
    vencimento: i ? iso(new Date(inicio).getTime() + i * 7 * 86400000) : iso(criacao),
    valor: (i === 0 ? primeira : base + (i === n - 1 ? restante - base * (n - 1) : 0)) / 100,
    status: "pendente", pagoEm: null, idEvento: null
  }));
}

export function validar(ctx, cliente, s, existente = false) {
  const FC = ctx.FC, campos = {}, agora = ctx.agora();
  const v = FC.veiculoById(s.veiculoId);
  const lr = FC.lojaById(s.lojaRetirada), ld = FC.lojaById(s.lojaDevolucao || s.lojaRetirada);
  if (!v || !v.ativo) campos.veiculo = "Veículo não encontrado.";
  if (!lr) campos.lojaRetirada = "Loja de retirada inválida.";
  if (!ld) campos.lojaDevolucao = "Loja de devolução inválida.";
  const ini = new Date(s.inicio), fim = new Date(s.fim);
  if (isNaN(ini) || isNaN(fim)) campos.datas = "Datas inválidas.";
  else {
    if (!existente && ini.getTime() < agora.getTime() + (FC.cfg().antecedenciaMin || 0) * 60000) campos.inicio = "A retirada precisa ser no futuro.";
    if (fim <= ini) campos.fim = "A devolução precisa ser depois da retirada.";
    // ano de 4 dígitos e período limitado; grava ISO normalizado (os gatilhos de ocupação comparam texto)
    else if (ini.getUTCFullYear() < 2000 || fim.getUTCFullYear() > 2100 || fim - ini > 366 * 86400000) campos.fim = "Período de locação fora do permitido.";
    else { s.inicio = iso(ini); s.fim = iso(fim); }
  }
  if (!s.aceite || !s.aceite.versao) campos.aceite = "É preciso aceitar os termos, o preço e a política de cancelamento.";
  const extras = FC.validarExtras(s, false);
  if (extras.length) campos.extras = extras.join(" ");
  if (s.aceite && s.aceite.versao !== FC.db.termosVersao) campos.aceite = "A versão dos termos mudou. Revise e aceite novamente.";
  if (s.plano) {
    const plano = FC.planoApp(s.plano);
    if (!plano || !v || !plano.grupos.includes(v.grupo)) campos.plano = "Plano incompatível com o veículo.";
    if (fim - ini < 7 * 86400000) campos.plano = "O plano exige pelo menos sete dias.";
    if (!s.ear) campos.ear = "Informe a autorização EAR para o plano de motorista de aplicativo (simulado).";
    if (s.motorista) campos.motorista = "O plano para motoristas de aplicativo exige que o próprio cliente dirija.";
  }
  if (Object.keys(campos).length) return campos;
  if (lr.id !== ld.id && !FC.cfg().devolucaoOutraLoja.habilitada) campos.lojaDevolucao = "Devolução em outra loja ainda não está liberada.";
  const hr = FC.validaHorario(lr, ini); if (!hr.ok) campos.inicio = hr.msg;
  const hd = FC.validaHorario(ld, fim); if (!hd.ok) campos.fim = hd.msg;
  if (s.motorista) {
    const m = FC.motoristaById(s.motorista);
    if (!m || !m.ativo || !Array.isArray(m.lojas) || m.lojas.indexOf(lr.id) < 0 || !FC.categoriaCompativel(m.categoria, v) || !m.validade || new Date(m.validade) <= fim) campos.motorista = "Motorista indisponível para esta loja, veículo ou período.";
  } else {
    const cp = s.condutorPrincipal || {};
    // o próprio cliente com CNH no perfil: vale a do perfil, não a que o navegador mandou
    const cnh = cp.proprio && cliente.cnh ? cliente.cnh : limparCnh(cp.cnh || cp);
    const av = FC.avaliaCondutor(cnh, v, fim, "Condutor principal");
    if (!av.ok) campos.cnh = av.motivos.join(" ");
  }
  (s.condutores || []).forEach((c, i) => {
    const av = FC.avaliaCondutor(limparCnh(c && (c.cnh || c)), v, fim, "Condutor adicional " + (i + 1));
    if (!av.ok) campos["condutor" + i] = av.motivos.join(" ");
  });
  if ((s.condutores || []).length > FC.cfg().maxCondutoresAdicionais) campos.condutores = "Número de condutores adicionais acima do permitido.";
  return Object.keys(campos).length ? campos : null;
}

export async function criarReserva(ctx, cliente, sel) {
  const FC = ctx.FC;
  if (!sel || !Array.isArray(sel.protecoes || []) || !Array.isArray(sel.acessorios || []) || (sel.protecoes || []).length > 20 || (sel.acessorios || []).length > 20) return { erro: "Seleção de extras inválida.", status: 400 };
  const s = { veiculoId: sel.veiculoId, lojaRetirada: sel.lojaRetirada, lojaDevolucao: sel.lojaDevolucao || sel.lojaRetirada,
    inicio: sel.inicio, fim: sel.fim, motorista: sel.motorista || null, protecoes: sel.protecoes || [], acessorios: sel.acessorios || [],
    ear: !!sel.ear, configVersao: FC.cfg().versao, configSnapshot: JSON.parse(JSON.stringify(FC.cfg())), voo: String(sel.voo || "").slice(0, 80),
    km: sel.km || null, cupom: sel.cupom ? String(sel.cupom).trim().toUpperCase() : null, plano: sel.plano || null,
    condutorPrincipal: sel.condutorPrincipal ? { proprio: !!sel.condutorPrincipal.proprio, nome: String(sel.condutorPrincipal.nome || "").slice(0, 120), cnh: limparCnh(sel.condutorPrincipal.cnh) } : null,
    condutores: (Array.isArray(sel.condutores) ? sel.condutores.slice(0, 5) : []).map((c) => ({ nome: String((c && c.nome) || "").slice(0, 120), cnh: limparCnh(c && c.cnh) })),
    aceite: sel.aceite && sel.aceite.versao ? { versao: String(sel.aceite.versao).slice(0, 40) } : null };
  const campos = validar(ctx, cliente, s);
  if (campos) return { erro: "Revise os dados da reserva.", campos, status: 400 };
  const pr = await precoNoServidor(ctx, cliente, s);
  if (pr.erro) return { erro: pr.erro, campos: pr.campos, status: 400 };
  const preco = pr.preco;

  const agora = ctx.agora(), expira = iso(agora.getTime() + FC.cfg().holdMin * 60000);
  const ini = iso(s.inicio), fim = iso(s.fim);
  let codigo = null;
  for (let i = 0; i < 5 && !codigo; i++) { const c = FC.novoCodigo(); if (!(await ctx.db.prepare("SELECT 1 FROM reservas WHERE codigo = ?").bind(c).first())) codigo = c; }

  const precoGuardado = { total: preco.total, agora: preco.agora, caucao: preco.caucao, semanal: preco.semanal,
    configVersao: preco.configVersao, tarifaVersao: preco.tarifaVersao,
    itens: preco.itens.map((i) => ({ rotulo: i.rotulo, valor: Math.round(i.valor * 100) / 100, tipo: i.tipo })) };
  s.aceite = { versao: s.aceite.versao, data: iso(agora), autor: cliente.nome };
  const agoraIso = iso(agora);
  const stmts = [
    ctx.db.prepare("INSERT INTO reservas (codigo, cliente_id, veiculo_id, motorista_id, loja_retirada, loja_devolucao, inicio, fim, estado, pagamento, metodo, parcelas, preco_json, sel_json, dados_json, tarifa_versao, bloqueio_expira, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'aguardando_pagamento', 'pendente', NULL, 1, ?, ?, ?, ?, ?, ?)")
      .bind(codigo, cliente.id, s.veiculoId, s.motorista, s.lojaRetirada, s.lojaDevolucao, ini, fim, JSON.stringify(precoGuardado), JSON.stringify(s), JSON.stringify({cobrancasSemanais:cobrancasDoPlano(precoGuardado,ini,agora)}), preco.tarifaVersao, expira, agoraIso),
    ctx.db.prepare("INSERT INTO eventos (reserva_codigo, data, autor, texto) VALUES (?, ?, ?, ?)").bind(codigo, agoraIso, cliente.nome, "Reserva criada pelo site; aguardando pagamento até " + FC.horaBR(expira))
  ];
  if (s.cupom) stmts.push(ctx.db.prepare("INSERT INTO cupons_uso (codigo, reserva_codigo, cliente_id) VALUES (?, ?, ?)").bind(s.cupom, codigo, cliente.id));
  stmts.push(...gravarRecursos(ctx, { ...s, codigo, estado: "aguardando_pagamento" }, expira));
  try { await ctx.db.batch(stmts); }
  catch (e) { const conflito = erroConcorrencia(e); if (conflito) return conflito; throw e; }
  const cp = s.condutorPrincipal;
  if (cp && cp.proprio && cp.cnh && cp.cnh.categoria && !cliente.cnh) await gravarCnh(ctx, cliente.id, cp.cnh);
  return { reserva: await obterReserva(ctx, cliente.id, codigo) };
}

export async function obterReserva(ctx, clienteId, codigo) {
  const l = await ctx.db.prepare("SELECT * FROM reservas WHERE codigo=? AND cliente_id=?").bind(String(codigo || ""), clienteId).first();
  if (!l) return null;
  const ev = (await ctx.db.prepare("SELECT data,autor,texto FROM eventos WHERE reserva_codigo=? ORDER BY id").bind(l.codigo).all()).results;
  const pg = (await ctx.db.prepare("SELECT * FROM pagamentos WHERE reserva_codigo=? ORDER BY criado_em").bind(l.codigo).all()).results;
  const rb = (await ctx.db.prepare("SELECT * FROM reembolsos WHERE reserva_codigo=? ORDER BY criado_em").bind(l.codigo).all()).results;
  return linhaParaReserva(l, ev, ctx.agora(), pg, rb);
}
export async function listarReservas(ctx, clienteId) {
  const { results } = await ctx.db.prepare("SELECT * FROM reservas WHERE cliente_id=? ORDER BY criado_em DESC,rowid DESC").bind(clienteId).all();
  if (!results.length) return [];
  const pg = (await ctx.db.prepare("SELECT p.* FROM pagamentos p JOIN reservas r ON r.codigo=p.reserva_codigo WHERE r.cliente_id=?").bind(clienteId).all()).results;
  const rb = (await ctx.db.prepare("SELECT p.* FROM reembolsos p JOIN reservas r ON r.codigo=p.reserva_codigo WHERE r.cliente_id=?").bind(clienteId).all()).results;
  const ev = (await ctx.db.prepare("SELECT e.* FROM eventos e JOIN reservas r ON r.codigo=e.reserva_codigo WHERE r.cliente_id=? ORDER BY e.id").bind(clienteId).all()).results;
  const agrupar = xs => { const out = new Map(); for (const x of xs) { const k=x.reserva_codigo; if (!out.has(k)) out.set(k,[]); out.get(k).push(x); } return out; };
  const pgs=agrupar(pg),rbs=agrupar(rb),evs=agrupar(ev);
  return results.map(l => linhaParaReserva(l,evs.get(l.codigo),ctx.agora(),pgs.get(l.codigo)||[],rbs.get(l.codigo)||[]));
}
export async function listarTodasReservas(ctx) {
  const {results}=await ctx.db.prepare("SELECT * FROM reservas ORDER BY criado_em DESC,rowid DESC").all();
  if(!results.length)return [];
  const pg=(await ctx.db.prepare("SELECT * FROM pagamentos ORDER BY criado_em").all()).results;
  const rb=(await ctx.db.prepare("SELECT * FROM reembolsos ORDER BY criado_em").all()).results;
  const ev=(await ctx.db.prepare("SELECT * FROM eventos ORDER BY id").all()).results;
  const agrupar=xs=>{const m=new Map();for(const x of xs){if(!m.has(x.reserva_codigo))m.set(x.reserva_codigo,[]);m.get(x.reserva_codigo).push(x);}return m;};
  const pgs=agrupar(pg),rbs=agrupar(rb),evs=agrupar(ev),agora=ctx.agora();
  return results.map(l=>linhaParaReserva(l,evs.get(l.codigo),agora,pgs.get(l.codigo)||[],rbs.get(l.codigo)||[]));
}

// Pagamento simulado (RF45, RF79–RF82, RF84). Idempotente por idEvento; confirma só com bloqueio/capacidade.
const METODOS = { pix: "Pix", credito: "cartão de crédito", debito: "cartão de débito" };
const RESULTADOS = ["aprovado", "recusado", "pendente", "aprovado_tardio"];

export async function pagar(ctx, cliente, codigo, p) {
  const db = ctx.db, FC = ctx.FC;
  if (!METODOS[p && p.metodo]) return { erro: "Meio de pagamento inválido.", campos: { metodo: "Escolha Pix, crédito ou débito." }, status: 400 };
  if (RESULTADOS.indexOf(p.resultado) < 0) return { erro: "Resultado de simulação inválido.", status: 400 };
  const n = p.metodo === "credito" ? (p.parcelas == null ? 1 : Number(p.parcelas)) : 1;
  const previa = await obterReserva(ctx, cliente.id, codigo);
  if (previa && !FC.parcelasPermitidas(FC.valorAgora(previa)).includes(n)) return { erro: "Parcelamento fora da política vigente.", status: 400, campos: { parcelas: "Escolha uma das parcelas disponíveis." } };
  const idEvento = String(p.idEvento || "").slice(0, 80);
  if (!idEvento) return { erro: "Identificador do pagamento ausente.", status: 400 };
  const l = await db.prepare("SELECT * FROM reservas WHERE codigo = ? AND cliente_id = ?").bind(String(codigo || ""), cliente.id).first();
  if (!l) return { erro: "Reserva não encontrada.", status: 404 };
  const duplicado = async (msg) => ({ reserva: await obterReserva(ctx, cliente.id, l.codigo), duplicado: true, msg: msg || "Este pagamento já foi processado; nada foi cobrado de novo." });
  if (await db.prepare("SELECT 1 FROM pagamentos WHERE id_evento = ?").bind(idEvento).first()) return duplicado();
  if (l.pagamento === "aprovado") return duplicado("Pagamento já aprovado anteriormente; confirmação não duplicada.");
  if (l.estado !== "aguardando_pagamento") return { erro: "Esta reserva não está aguardando pagamento.", status: 409 };

  // só uma requisição por vez processa esta reserva (RF80, RNF34): quem não conseguir marcar "processando" para aqui
  const anterior = l.pagamento;
  const marcou = await db.prepare("UPDATE reservas SET pagamento = 'processando' WHERE codigo = ? AND cliente_id = ? AND estado = 'aguardando_pagamento' AND pagamento NOT IN ('aprovado', 'processando')")
    .bind(l.codigo, cliente.id).run();
  if (marcou.meta.changes !== 1) {
    const atual = await db.prepare("SELECT pagamento FROM reservas WHERE codigo = ?").bind(l.codigo).first();
    if (atual && atual.pagamento === "aprovado") return duplicado("Pagamento já aprovado anteriormente; confirmação não duplicada.");
    return { erro: "Este pagamento já está sendo processado. Aguarde um instante.", status: 409 };
  }
  const devolver = () => db.prepare("UPDATE reservas SET pagamento = ? WHERE codigo = ? AND pagamento = 'processando'").bind(anterior, l.codigo).run();
  try {
    return await processarPagamento(ctx, cliente, l, p, idEvento);
  } catch (e) {
    await devolver();
    if (await db.prepare("SELECT 1 FROM pagamentos WHERE id_evento = ?").bind(idEvento).first()) return duplicado();
    throw e;
  }
}

async function processarPagamento(ctx, cliente, l, p, idEvento) {
  const db = ctx.db, FC = ctx.FC;
  const agora = ctx.agora(), agoraIso = iso(agora), nome = METODOS[p.metodo];
  const parcelas = p.metodo === "credito" ? Math.max(1, Math.min(12, Number(p.parcelas) || 1)) : 1;
  const preco = JSON.parse(l.preco_json), valor = preco.agora != null ? preco.agora : preco.total;
  const dados = JSON.parse(l.dados_json || "{}");
  if (dados.cobrancasSemanais?.length && p.resultado !== "recusado" && p.resultado !== "pendente") {
    dados.cobrancasSemanais[0] = { ...dados.cobrancasSemanais[0], status:"paga", pagoEm:agoraIso, idEvento };
  }
  const ev = (texto, autor) => db.prepare("INSERT INTO eventos (reserva_codigo, data, autor, texto) VALUES (?, ?, ?, ?)").bind(l.codigo, agoraIso, autor || "simulador", texto);
  const regPg = db.prepare("INSERT INTO pagamentos (id_evento, reserva_codigo, metodo, parcelas, valor, resultado, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(idEvento, l.codigo, p.metodo, parcelas, valor, p.resultado, agoraIso);

  if (p.resultado === "recusado" || p.resultado === "pendente") {
    const estadoPg = p.resultado === "recusado" ? "recusado" : "pendente";
    await db.batch([regPg, db.prepare("UPDATE reservas SET pagamento = ?, metodo = ? WHERE codigo = ?").bind(estadoPg, p.metodo, l.codigo),
      ev(p.resultado === "recusado" ? "Pagamento recusado (" + nome + "); reserva não confirmada" : "Pagamento em análise (" + nome + ")")]);
    return { reserva: await obterReserva(ctx, cliente.id, l.codigo),
      msg: p.resultado === "recusado" ? "Pagamento recusado. A reserva não foi confirmada; tente outro meio enquanto o bloqueio estiver ativo." : "Pagamento em análise. A reserva só será confirmada após a aprovação." };
  }

  let ok = true;
  const tardio = p.resultado === "aprovado_tardio" || (!!l.bloqueio_expira && l.bloqueio_expira <= agoraIso);
  const sel = JSON.parse(l.sel_json);
  const recursoStmts = gravarRecursos(ctx, { ...sel, codigo: l.codigo, estado: "confirmada" });
  const parc = parcelas > 1 ? ", " + parcelas + "x" : "";
  if (ok) {
    try { await db.batch([regPg,
      db.prepare("UPDATE reservas SET verificado_em=? WHERE codigo=?").bind(agoraIso,l.codigo), ...recursoStmts,
      db.prepare("UPDATE reservas SET estado = 'confirmada', pagamento = 'aprovado', metodo = ?, parcelas = ?, bloqueio_expira = NULL WHERE codigo = ?").bind(p.metodo, parcelas, l.codigo),
      db.prepare("UPDATE reservas SET dados_json=? WHERE codigo=?").bind(JSON.stringify(dados),l.codigo),
      ev("Pagamento aprovado (" + nome + parc + ")"),
      ev(tardio ? "Aprovação após o fim do bloqueio: o veículo ainda estava livre e a reserva foi confirmada após nova verificação (RF81)" : "Reserva confirmada após aprovação do pagamento e verificação final de capacidade (RF80)", "sistema")]);
    const reserva=await obterReserva(ctx, cliente.id, l.codigo);
    await registrarConfirmacao(ctx,cliente,reserva);
    return { reserva, msg: "Pagamento aprovado e reserva confirmada." };
    } catch(e) { if (!erroConcorrencia(e)) throw e; ok=false; }
  }
  await db.batch([regPg,
    db.prepare("DELETE FROM ocupacao WHERE ref=?").bind(l.codigo),
    db.prepare("DELETE FROM ocupacao_acessorios WHERE reserva_codigo=?").bind(l.codigo),
    db.prepare("INSERT INTO reembolsos(id,reserva_codigo,valor,motivo,criado_em) VALUES(?,?,?,?,?)").bind("RB-"+idEvento,l.codigo,valor,"Aprovação tardia sem capacidade",agoraIso),
    db.prepare("UPDATE reservas SET estado = 'excecao', pagamento = 'aprovado', metodo = ?, parcelas = ?, bloqueio_expira = NULL WHERE codigo = ?").bind(p.metodo, parcelas, l.codigo),
    ev("Pagamento aprovado (" + nome + parc + ")"),
    ev("Pagamento aprovado sem capacidade disponível: exceção aberta e reembolso integral de " + FC.brl(valor) + " iniciado (RF81, RF82)", "sistema")]);
  return { reserva: await obterReserva(ctx, cliente.id, l.codigo),
    msg: "O pagamento foi aprovado depois que o veículo deixou de estar disponível. Nenhum outro veículo foi reservado e o reembolso integral foi iniciado." };
}

export async function cancelar(ctx, cliente, codigo, dados = {}) {
  const { comandoCliente } = await import("./pos-venda.mjs");
  return comandoCliente(ctx, cliente, codigo, "cancelar", dados);
}
