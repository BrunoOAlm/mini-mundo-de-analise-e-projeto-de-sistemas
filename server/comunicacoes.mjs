import { confereSenha, novoToken } from "./cripto.mjs";

const tipos=new Set(["Acesso aos meus dados","Correção de dados","Exclusão de dados","Revogar consentimento de marketing"]);

export function mensagemPublica(x,agora){
  return {id:x.id,clienteId:x.cliente_id,ref:x.reserva_codigo,para:x.para,canal:x.canal,evento:x.evento,assunto:x.assunto,corpo:x.corpo,
    data:x.criado_em,agendadoPara:x.agendado_para,status:x.status==="agendada"&&x.agendado_para<=agora?"entregue (simulado)":x.status,servidor:true};
}
export async function listarMensagens(ctx,cliente){
  const rows=(await ctx.db.prepare("SELECT * FROM mensagens WHERE cliente_id=? ORDER BY criado_em DESC").bind(cliente.id).all()).results;
  const agora=ctx.agora().toISOString();
  return rows.map(x=>mensagemPublica(x,agora));
}

export async function registrarConfirmacao(ctx,cliente,reserva){
  const agora=ctx.agora(),inicio=new Date(reserva.inicio),fim=new Date(reserva.fim);
  const lista=[
    {id:"MSG-"+reserva.codigo+"-CONF",evento:"confirmacao",assunto:"Reserva "+reserva.codigo+" confirmada",corpo:"Pagamento aprovado no simulador. Confira os detalhes na conta.",quando:null},
    {id:"MSG-"+reserva.codigo+"-RET",evento:"lembrete_retirada",assunto:"Retirada de "+reserva.codigo,corpo:"Confira loja e horário antes da retirada.",quando:new Date(Math.max(agora.getTime(),inicio.getTime()-86400000))},
    {id:"MSG-"+reserva.codigo+"-DEV",evento:"lembrete_devolucao",assunto:"Devolução de "+reserva.codigo,corpo:"Confira loja e horário antes da devolução.",quando:new Date(Math.max(agora.getTime(),fim.getTime()-86400000))}
  ];
  try{
    await ctx.db.batch(lista.map(m=>ctx.db.prepare("INSERT OR IGNORE INTO mensagens(id,cliente_id,reserva_codigo,para,canal,evento,assunto,corpo,status,criado_em,agendado_para) VALUES(?,?,?,?,?,?,?,?,?,?,?)")
      .bind(m.id,cliente.id,reserva.codigo,cliente.email,"e-mail",m.evento,m.assunto,m.corpo,ctx.simularFalhaMensagem&&m.evento==="confirmacao"?"falha (simulada)":m.quando?"agendada":"entregue (simulado)",agora.toISOString(),m.quando?.toISOString()||null)));
  }catch(e){console.error("Mensagens simuladas não registradas",e);}
}

export const pedidoPublico=x=>({protocolo:x.protocolo,clienteId:x.cliente_id,tipo:x.tipo,detalhes:x.detalhes,data:x.criado_em,status:x.status,resposta:x.resposta,servidor:true});
export async function listarPedidos(ctx,cliente){
  const rows=(await ctx.db.prepare("SELECT * FROM pedidos_privacidade WHERE cliente_id=? ORDER BY criado_em DESC").bind(cliente.id).all()).results;
  return rows.map(pedidoPublico);
}

export async function pedirPrivacidade(ctx,cliente,d){
  if(!tipos.has(d.tipo))return {erro:"Tipo de pedido inválido.",status:400};
  if(!await confereSenha(String(d.senha||""),cliente.senha_hash))return {erro:"Senha incorreta.",status:400};
  const detalhes=String(d.detalhes||"").trim();
  if(detalhes.length>2000)return {erro:"Limite de 2.000 caracteres nos detalhes.",status:400};
  const protocolo="LGPD-"+novoToken().replace(/[^A-Za-z0-9]/g,"X").slice(0,10).toUpperCase(),data=ctx.agora().toISOString();
  const revogar=d.tipo==="Revogar consentimento de marketing";
  const resposta=revogar?"Consentimento de marketing revogado imediatamente.":null;
  const comandos=[ctx.db.prepare("INSERT INTO pedidos_privacidade(protocolo,cliente_id,tipo,detalhes,criado_em,status,resposta) VALUES(?,?,?,?,?,?,?)")
    .bind(protocolo,cliente.id,d.tipo,detalhes,data,revogar?"concluído":"recebido",resposta)];
  if(revogar)comandos.push(ctx.db.prepare("UPDATE clientes SET preferencias_json=? WHERE id=?")
    .bind(JSON.stringify({marketing:false,newsletter:false}),cliente.id));
  await ctx.db.batch(comandos);
  return {pedido:{protocolo,clienteId:cliente.id,tipo:d.tipo,detalhes,data,status:revogar?"concluído":"recebido",resposta,servidor:true}};
}
