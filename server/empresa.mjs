// Ponte do protótipo: reservas compartilhadas; cadastros administrativos continuam locais (RNF25).
import { novoToken, sha256hex } from "./cripto.mjs";
import { linhaParaCliente, perfilPublico } from "./contas.mjs";
import { listarTodasReservas, obterReserva } from "./reservas.mjs";
import { gravarAlteracao, pagoLiquido } from "./pos-venda.mjs";
import { mensagemPublica, pedidoPublico } from "./comunicacoes.mjs";
const escopo=(u,r)=>u.lojas.includes("*")||u.lojas.includes(r.lojaRetirada)||u.lojas.includes(r.lojaDevolucao);
export async function entrarEmpresa(ctx,d){
  const u=ctx.FC.db.usuarios.find(u=>u.ativo&&u.email===String(d.ident||"").trim().toLowerCase());
  const ident="empresa:"+String(d.ident||"").trim().toLowerCase(),agora=ctx.agora().getTime();
  const t=await ctx.db.prepare("SELECT n,ate FROM tentativas WHERE ident=?").bind(ident).first();
  if(t?.ate>agora)return {erro:"Acesso temporariamente bloqueado.",status:429};
  if(!u||u.senhaHash!==ctx.FC.hash(String(d.senha||""))){const n=(t?.n||0)+1;await ctx.db.prepare("INSERT INTO tentativas(ident,n,ate) VALUES(?,?,?) ON CONFLICT(ident) DO UPDATE SET n=excluded.n,ate=excluded.ate").bind(ident,n,n>=5?agora+600000:0).run();return {erro:"E-mail ou senha incorretos.",status:401};}
  await ctx.db.prepare("DELETE FROM tentativas WHERE ident=?").bind(ident).run();
  const token=novoToken();await ctx.db.prepare("INSERT INTO sessoes_empresa(token_hash,usuario_id,expira_em) VALUES(?,?,?)").bind(await sha256hex(token),u.id,new Date(agora+8*3600000).toISOString()).run();
  return {usuario:{id:u.id,nome:u.nome,perfil:u.perfil,lojas:u.lojas},token};
}
export async function usuarioEmpresa(ctx,token){
  if(!token)return null;
  const s=await ctx.db.prepare("SELECT usuario_id FROM sessoes_empresa WHERE token_hash=? AND expira_em>?").bind(await sha256hex(token),ctx.agora().toISOString()).first();
  return s&&ctx.FC.db.usuarios.find(u=>u.id===s.usuario_id&&u.ativo);
}
export async function sairEmpresa(ctx,token){
  if(token)await ctx.db.prepare("DELETE FROM sessoes_empresa WHERE token_hash=?").bind(await sha256hex(token)).run();
}
export async function reservasEmpresa(ctx,u){
  const clientes=(await ctx.db.prepare("SELECT * FROM clientes").all()).results.map(linhaParaCliente);
  const reservas=(await listarTodasReservas(ctx)).filter(r=>escopo(u,r));
  const ids=new Set(reservas.map(r=>r.clienteId));
  const pedidosRaw=(await ctx.db.prepare("SELECT * FROM pedidos_privacidade ORDER BY criado_em DESC").all()).results;
  if(u.perfil==="gestor")pedidosRaw.forEach(p=>ids.add(p.cliente_id));
  // frota não tem clientes nem atendimento: recebe só nome e dados de habilitação para a vistoria, sem LGPD e mensagens
  if(u.perfil==="frota")return {reservas,clientes:clientes.filter(c=>ids.has(c.id)).map(c=>({id:c.id,nome:c.nome,cnh:c.cnh?{categoria:c.cnh.categoria,validade:c.cnh.validade,status:c.cnh.status}:null})),pedidos:[],mensagens:[]};
  const mensagensRaw=(await ctx.db.prepare("SELECT * FROM mensagens ORDER BY criado_em DESC").all()).results;
  return {reservas,clientes:clientes.filter(c=>ids.has(c.id)).map(perfilPublico),
    pedidos:pedidosRaw.filter(p=>ids.has(p.cliente_id)).map(pedidoPublico),
    mensagens:mensagensRaw.filter(m=>ids.has(m.cliente_id)).map(m=>mensagemPublica(m,ctx.agora().toISOString()))};
}
export async function responderPedidoEmpresa(ctx,u,protocolo,d){
  if(u.perfil==="frota")return {erro:"Seu perfil não pode responder pedidos de privacidade.",status:403};
  const p=await ctx.db.prepare("SELECT * FROM pedidos_privacidade WHERE protocolo=?").bind(protocolo).first();
  if(!p)return {erro:"Pedido não encontrado.",status:404};
  if(u.perfil!=="gestor"){
    const rs=(await ctx.db.prepare("SELECT loja_retirada,loja_devolucao FROM reservas WHERE cliente_id=?").bind(p.cliente_id).all()).results;
    if(!rs.some(r=>u.lojas.includes(r.loja_retirada)||u.lojas.includes(r.loja_devolucao)))return {erro:"Pedido fora do seu escopo.",status:404};
  }
  if(p.status==="concluído")return {erro:"Pedido já concluído.",status:409};
  const resposta=String(d.resposta||"").trim();
  if(resposta.length<10||resposta.length>2000)return {erro:"Escreva uma resposta de 10 a 2.000 caracteres.",status:400};
  const c=await ctx.db.prepare("SELECT email FROM clientes WHERE id=?").bind(p.cliente_id).first();
  const agora=ctx.agora().toISOString();
  await ctx.db.batch([
    ctx.db.prepare("UPDATE pedidos_privacidade SET status='concluído',resposta=? WHERE protocolo=? AND status='recebido'").bind(resposta,protocolo),
    ctx.db.prepare("INSERT OR IGNORE INTO mensagens(id,cliente_id,reserva_codigo,para,canal,evento,assunto,corpo,status,criado_em) VALUES(?,?,NULL,?,?,?,?,?,?,?)")
      .bind("MSG-"+protocolo+"-RESP",p.cliente_id,c.email,"e-mail","privacidade","Pedido "+protocolo+" concluído",resposta,"entregue (simulado)",agora)
  ]);
  return {pedido:pedidoPublico({...p,status:"concluído",resposta})};
}
export async function atualizarReservaEmpresa(ctx,u,codigo,p){
  const l=await ctx.db.prepare("SELECT cliente_id FROM reservas WHERE codigo=?").bind(codigo).first();
  const r=l&&await obterReserva(ctx,l.cliente_id,codigo);
  if(!r||!escopo(u,r))return {erro:"Reserva não encontrada no seu escopo.",status:404};
  if(r.pagamento==="processando")return {erro:"Aguarde o processamento do pagamento.",status:409};
  if(p.revisao!==r.revisao)return {erro:"A reserva mudou; atualize os dados.",status:409};
  const transicoes={aguardando_pagamento:["aguardando_pagamento","cancelada"],confirmada:["confirmada","em_andamento","cancelada"],em_andamento:["em_andamento","encerrada"],encerrada:["encerrada"],cancelada:["cancelada"],expirada:["expirada"],excecao:["excecao"]};
  if(!transicoes[r.estado]?.includes(p.estado))return {erro:"Transição de estado inválida.",status:409};
  const operacao=u.perfil==="frota",novo={...r};
  if(operacao && ["cancelada"].includes(p.estado))return {erro:"Seu perfil não pode cancelar reservas.",status:403};
  for(const k of operacao?["retirada","devolucao","sinistros"]:["retirada","devolucao","sinistros","infracoes","despesas","caucaoStatus"])if(p[k]!==undefined)novo[k]=p[k];
  novo.estado=p.estado;
  if(novo.estado==="em_andamento"&&(!novo.retirada?.aceite||r.pagamento!=="aprovado"))return {erro:"Retirada exige pagamento e aceite.",status:400};
  if(novo.estado==="encerrada"&&!novo.devolucao?.aceite)return {erro:"Registre a devolução e o aceite.",status:400};
  for(const d of novo.despesas||[])if(!Number.isFinite(d.valor)||d.valor<0||!d.descricao||!d.evidencia)return {erro:"Despesa exige valor, descrição e evidência.",status:400};
  const extras=[],agora=ctx.agora().toISOString();
  if(!operacao){let disponivel=pagoLiquido(r);const existentes=new Set(r.reembolsos.map(x=>x.id));for(const rb of p.reembolsos||[]){if(existentes.has(rb.id))continue;if(!(rb.valor>0)||rb.valor>disponivel||!rb.motivo)return {erro:"Reembolso excede o pagamento disponível ou não tem motivo.",status:400};disponivel-=rb.valor;extras.push(ctx.db.prepare("INSERT INTO reembolsos(id,reserva_codigo,valor,motivo,criado_em) VALUES(?,?,?,?,?)").bind(String(rb.id).slice(0,100),codigo,rb.valor,String(rb.motivo).slice(0,500),agora));}}
  return gravarAlteracao(ctx,r,novo,u.nome,"Operação administrativa: "+novo.estado,extras,p.idComando);
}
