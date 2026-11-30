import { obterReserva, validar, cobrancasDoPlano } from "./reservas.mjs";
import { gravarRecursos, erroConcorrencia } from "./recursos.mjs";
import { novoToken } from "./cripto.mjs";

const centavos = n => Math.round(n * 100) / 100;
const falha = (erro, status = 400) => ({ erro, status });
export const pagoLiquido = r => centavos((r.pagamentos || []).filter(p => /^aprovado/.test(p.resultado)).reduce((n,p) => n+p.valor,0) - (r.reembolsos || []).reduce((n,p) => n+p.valor,0));

export async function cotarAlteracao(ctx, cliente, codigo, p) {
  const r = await obterReserva(ctx, cliente.id, codigo);
  if (!r) return falha("Reserva não encontrada.",404);
  if (!["confirmada","em_andamento"].includes(r.estado)) return falha("Esta reserva não pode ser alterada neste estado.",409);
  if (p.acao !== "prorrogar" && (r.estado !== "confirmada" || new Date(r.inicio) <= ctx.agora())) return falha("A reserva já iniciou; use a prorrogação.",409);
  const fim = new Date(p.fim || r.fim);
  if(isNaN(fim))return falha("Data de devolução inválida.");
  const sel = { ...r, fim: fim.toISOString(), protecoes: p.protecoes === undefined ? r.protecoes : p.protecoes,
    acessorios: p.acessorios === undefined ? r.acessorios : p.acessorios };
  if (p.acao === "prorrogar" && new Date(sel.fim) <= new Date(r.fim)) return falha("A nova devolução precisa ser depois da atual.");
  const campos = validar(ctx,cliente,sel,true);
  if (campos) return { erro:"Revise a alteração.",campos,status:400 };
  const conflito = await ctx.db.prepare("SELECT 1 FROM ocupacao WHERE recurso=? AND ref<>? AND inicio<? AND fim>? AND (expira_em IS NULL OR expira_em>?)")
    .bind("V:"+r.veiculoId,r.codigo,sel.fim,sel.inicio,ctx.agora().toISOString()).first();
  if (conflito) return falha("Veículo indisponível para o novo período.",409);
  if (r.motorista) {
    const motoristaOcupado = await ctx.db.prepare("SELECT 1 FROM ocupacao WHERE recurso=? AND ref<>? AND inicio<? AND fim>? AND (expira_em IS NULL OR expira_em>?)")
      .bind("M:"+r.motorista,r.codigo,sel.fim,sel.inicio,ctx.agora().toISOString()).first();
    if (motoristaOcupado) return falha("Motorista indisponível para o novo período.",409);
  }
  const preco = ctx.FC.calcularPreco(sel,{clienteId:cliente.id});
  const diferenca = centavos(preco.total-r.preco.total);
  const semanasNovas = (preco.semanal?.semanas || 0) - (r.preco.semanal?.semanas || 0);
  const agendar = !!r.preco.semanal && semanasNovas > 0 && diferenca > 0 && p.acao === "prorrogar" &&
    JSON.stringify(sel.protecoes) === JSON.stringify(r.protecoes) && JSON.stringify(sel.acessorios) === JSON.stringify(r.acessorios);
  return { cotacao:{ codigo, revisao:r.revisao, fim:sel.fim, protecoes:sel.protecoes, acessorios:sel.acessorios,
    totalAnterior:r.preco.total, preco, diferenca, aPagarAgora:agendar ? 0 : Math.max(0,diferenca), agendar, plano:r.plano || null } };
}

// Atualização com versão e recursos no mesmo batch. A reserva do servidor sempre prevalece sobre cópias locais.
export async function gravarAlteracao(ctx, anterior, proxima, autor, texto, extra = [], id) {
  const agora=ctx.agora().toISOString(), q=(sql,...args)=>ctx.db.prepare(sql).bind(...args);
  const dados={};
  for (const k of ["configVersao","configSnapshot","caucaoStatus","despesas","infracoes","sinistros","retirada","devolucao","checkin","avaliacao","cobrancasSemanais","voo","transferencia"]) if(proxima[k]!==undefined) dados[k]=proxima[k];
  const selecao={};
  for(const k of ["veiculoId","lojaRetirada","lojaDevolucao","inicio","fim","motorista","protecoes","acessorios","km","cupom","plano","ear","condutorPrincipal","condutores","aceite","configVersao","configSnapshot","tarifaVersao"]) if(proxima[k]!==undefined) selecao[k]=proxima[k];
  const comando=id || novoToken();
  const stmts=[q("INSERT INTO comandos_reserva(id,codigo,revisao) VALUES(?,?,?)",comando,anterior.codigo,anterior.revisao),
    q("UPDATE reservas SET inicio=?,fim=?,estado=?,pagamento=?,preco_json=?,sel_json=?,dados_json=?,revisao=revisao+1,verificado_em=?,bloqueio_expira=? WHERE codigo=?",proxima.inicio,proxima.fim,proxima.estado,proxima.pagamento,JSON.stringify(proxima.preco),JSON.stringify(selecao),JSON.stringify(dados),agora,proxima.bloqueioExpira || null,proxima.codigo),
    ...gravarRecursos(ctx,proxima,proxima.estado==="aguardando_pagamento"?proxima.bloqueioExpira:null), ...extra,
    q("INSERT INTO eventos(reserva_codigo,data,autor,texto) VALUES(?,?,?,?)",proxima.codigo,agora,autor,texto)];
  try { await ctx.db.batch(stmts); }
  catch(e){const c=erroConcorrencia(e);if(c)return c;throw e;}
  return { reserva:await obterReserva(ctx,anterior.clienteId,anterior.codigo) };
}

export async function comandoCliente(ctx, cliente, codigo, acao, p = {}) {
  const r=await obterReserva(ctx,cliente.id,codigo);
  if(!r)return falha("Reserva não encontrada.",404);
  if(p.revisao!==undefined && p.revisao!==r.revisao)return falha("A reserva mudou. Atualize antes de confirmar.",409);
  const novo=structuredClone(r),agora=ctx.agora().toISOString(),q=(sql,...args)=>ctx.db.prepare(sql).bind(...args),extra=[];
  let texto;
  const reembolsar=(valor,motivo)=>{valor=centavos(Math.min(valor,pagoLiquido(r)));if(valor>0)extra.push(q("INSERT INTO reembolsos(id,reserva_codigo,valor,motivo,criado_em) VALUES(?,?,?,?,?)",novoToken(),codigo,valor,motivo,agora));};
  if(acao==="cancelar"){
    if(r.estado==="cancelada")return {reserva:r,duplicado:true};
    if(!["aguardando_pagamento","confirmada","expirada"].includes(r.estado)||r.pagamento==="processando"||new Date(r.inicio)<=ctx.agora())return falha("Esta reserva não pode mais ser cancelada por aqui.",409);
    const cfg=r.configSnapshot?.cancelamento || ctx.FC.cfg().cancelamento;
    const pago=pagoLiquido(r),horas=(new Date(r.inicio)-ctx.agora())/36e5;
    const multa=horas>=cfg.semMultaAteHoras?0:centavos(pago*cfg.multaPct/100);
    if(pago>0 && (!p.aceite || p.reembolso!==centavos(pago-multa)))return {erro:"Confira a multa e o reembolso e confirme o aceite.",status:400,politica:{multa,reembolso:centavos(pago-multa)}};
    novo.estado="cancelada";novo.bloqueioExpira=null;reembolsar(pago-multa,"Cancelamento pelo cliente (política de demonstração)");texto="Cancelada pelo cliente; multa "+ctx.FC.brl(multa);
  }else if(acao==="alterar"||acao==="prorrogar"){
    const c=await cotarAlteracao(ctx,cliente,codigo,{...p,acao});if(c.erro)return c;
    const v=c.cotacao;
    if(!p.aceite || p.total!==v.preco.total)return falha("Refaça a cotação e aceite o novo total.",409);
    if(v.aPagarAgora>0 && (!['pix','credito','debito'].includes(p.metodo)||p.resultado!=="aprovado"))return falha("A diferença precisa ser aprovada no simulador antes da alteração.");
    if(v.aPagarAgora>0)extra.push(q("INSERT INTO pagamentos(id_evento,reserva_codigo,metodo,parcelas,valor,resultado,criado_em) VALUES(?,?,?,?,?,?,?)",p.idEvento||novoToken(),codigo,p.metodo,1,v.aPagarAgora,"aprovado",agora));
    if(v.diferenca<0&&r.preco.semanal&&v.preco.semanal){
      // plano semanal encurtado: devolve só o que passou do devido pelas semanas já pagas e refaz a agenda
      const nova=cobrancasDoPlano(v.preco,r.inicio,new Date(r.criadoEm||agora)),antigas=novo.cobrancasSemanais||[];
      nova.forEach(c=>{const a=antigas.find(x=>x.semana===c.semana);if(a&&a.status==="paga")Object.assign(c,{status:"paga",pagoEm:a.pagoEm,idEvento:a.idEvento});});
      const devido=nova.filter(c=>c.status==="paga").reduce((n,c)=>n+c.valor,0);
      reembolsar(Math.min(-v.diferenca,pagoLiquido(r)-devido),"Diferença de alteração");novo.cobrancasSemanais=nova;
    }else if(v.diferenca<0)reembolsar(-v.diferenca,"Diferença de alteração");
    if(v.agendar){
      const anteriores=novo.cobrancasSemanais || [], qtd=v.preco.semanal.semanas- (r.preco.semanal?.semanas||0);
      const cent=Math.round(v.diferenca*100), base=Math.floor(cent/qtd), inicio=new Date(r.inicio).getTime();
      for(let i=0;i<qtd;i++){
        const semana=(r.preco.semanal?.semanas||0)+i+1;
        anteriores.push({semana,inicio:new Date(inicio+(semana-1)*7*86400000).toISOString(),vencimento:new Date(inicio+(semana-1)*7*86400000).toISOString(),valor:(base+(i===qtd-1?cent-base*qtd:0))/100,status:"pendente",pagoEm:null,idEvento:null});
      }
      novo.cobrancasSemanais=anteriores;
    }
    Object.assign(novo,{fim:v.fim,protecoes:v.protecoes,acessorios:v.acessorios,preco:v.preco});texto=(acao==="prorrogar"?"Prorrogação":"Alteração")+" aceita; diferença "+ctx.FC.brl(v.diferenca);
  }else if(acao==="checkin"){
    if(r.estado!=="confirmada"||r.pagamento!=="aprovado"||new Date(r.inicio)<=ctx.agora())return falha("Check-in indisponível neste estado.",409);
    if(!p.aceite)return falha("Confirme os dados antes do check-in.");
    novo.checkin={data:agora,token:novoToken(),titular:cliente.nome,simulado:true};texto="Check-in online concluído (simulado)";
  }else if(acao==="avaliar"){
    if(r.estado!=="encerrada"||r.avaliacao)return falha("A avaliação só pode ser enviada uma vez, após a devolução.",409);
    if(!Number.isInteger(p.nota)||p.nota<1||p.nota>5)return falha("Escolha uma nota de 1 a 5.");
    novo.avaliacao={nota:p.nota,comentario:String(p.comentario||"").slice(0,500),data:agora};texto="Avaliação recebida";
  }else if(acao==="contestar"){
    const d=novo.despesas[p.indice];if(!d||d.status!=="pendente")return falha("Despesa indisponível para contestação.",409);
    const motivo=String(p.motivo||"").trim();if(motivo.length<10||motivo.length>2000)return falha("Descreva o motivo entre 10 e 2000 caracteres.");
    d.contestacao={texto:motivo,data:agora};d.status="em contestação";texto="Despesa contestada pelo cliente";
  }else return falha("Ação não encontrada.",404);
  return gravarAlteracao(ctx,r,novo,cliente.nome,texto,extra,p.idComando);
}

export async function pagarSemana(ctx,cliente,codigo,p={}){
  const r=await obterReserva(ctx,cliente.id,codigo);
  if(!r)return falha("Reserva não encontrada.",404);
  if(p.revisao!==r.revisao)return falha("A reserva mudou. Atualize antes de pagar.",409);
  if(!["confirmada","em_andamento"].includes(r.estado)||r.pagamento!=="aprovado")return falha("Plano semanal indisponível neste estado.",409);
  const lista=r.cobrancasSemanais || [], semana=Number(p.semana), atual=lista.find(c=>c.semana===semana);
  if(!Number.isInteger(semana)||semana<2||!atual)return falha("Semana não encontrada.",404);
  if(atual.status==="paga")return {reserva:r,duplicado:true};
  if(lista.some(c=>c.semana<semana&&c.status!=="paga"))return falha("Pague as semanas anteriores primeiro.",409);
  if(ctx.agora()>new Date(atual.vencimento))return falha("O vencimento passou. Fale com a loja antes de continuar.",409);
  if(!["pix","credito","debito"].includes(p.metodo)||p.resultado!=="aprovado")return falha("A cobrança precisa de pagamento aprovado no simulador.");
  const idEvento=String(p.idEvento||"").slice(0,80);
  if(!idEvento)return falha("Identificador do pagamento ausente.");
  const proxima=structuredClone(r),item=proxima.cobrancasSemanais.find(c=>c.semana===semana);
  item.status="paga";item.pagoEm=ctx.agora().toISOString();item.idEvento=idEvento;
  const pg=ctx.db.prepare("INSERT INTO pagamentos(id_evento,reserva_codigo,metodo,parcelas,valor,resultado,criado_em) VALUES(?,?,?,?,?,?,?)")
    .bind(idEvento,codigo,p.metodo,1,item.valor,"aprovado",item.pagoEm);
  return gravarAlteracao(ctx,r,proxima,cliente.nome,"Semana "+semana+" paga antecipadamente (simulado)",[pg],p.idComando);
}
