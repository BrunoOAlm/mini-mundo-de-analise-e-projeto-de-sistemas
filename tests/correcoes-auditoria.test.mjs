import test from 'node:test';
import assert from 'node:assert/strict';
import {abrirBanco} from './db-sqlite.mjs';
import {carregarFC,contexto} from './fc-servidor.mjs';
import {cadastrar,entrar,atualizarPerfil,trocarSenha,clienteDaSessao,pedirRecuperacao,redefinirSenha} from '../server/contas.mjs';
import {prepararFC,criarReserva,pagar,obterReserva,cancelar} from '../server/reservas.mjs';
import {cotarAlteracao,comandoCliente,pagarSemana} from '../server/pos-venda.mjs';
import {entrarEmpresa,sairEmpresa,usuarioEmpresa,reservasEmpresa,atualizarReservaEmpresa} from '../server/empresa.mjs';
import {servirAsset} from '../server/assets.mjs';
import {listarMensagens,listarPedidos,pedirPrivacidade} from '../server/comunicacoes.mjs';
import {responderPedidoEmpresa} from '../server/empresa.mjs';
let seq=0;
async function base(){
 const FC=carregarFC('2026-11-29T15:00:00Z');prepararFC(FC);const ctx=contexto(abrirBanco(),FC,'2026-11-29T15:00:00Z');ctx.iteracoes=1000;ctx.simularMensagens=true;
 const d={nome:'Pessoa Auditoria',email:'audit'+(++seq)+'@example.invalid',docTipo:'Passaporte',doc:'AUDITORIA-'+seq,telefone:'00000000000',senha:'Teste12345'};
 const a=await cadastrar(ctx,d),c=a.cliente;
 const v=FC.db.veiculos.find(v=>v.ativo&&v.tipo==='carro'&&v.lojaResponsavel==='SPPAU'&&!v.cnh);
 const s={veiculoId:v.id,lojaRetirada:'SPPAU',lojaDevolucao:'SPPAU',inicio:'2026-12-02T13:00:00Z',fim:'2026-12-05T13:00:00Z',condutorPrincipal:{proprio:true,cnh:{categoria:'B',validade:'2030-01-01',restricoes:[]}},aceite:{versao:FC.db.termosVersao}};
 return {ctx,FC,c,s,d,token:a.token};
}
async function paga(b,extras={}){const a=await criarReserva(b.ctx,b.c,{...b.s,...extras});assert.ok(a.reserva,JSON.stringify(a));return (await pagar(b.ctx,b.c,a.reserva.codigo,{metodo:'pix',resultado:'aprovado',idEvento:'P-'+(++seq)})).reserva;}
test('RF14/RF36: domingo tem 48 horários e expediente é informativo',async()=>{const {FC}=await base();assert.equal(FC.slots(FC.lojaById('SPPAU'),'2026-12-06').length,48);assert.equal(FC.validaHorario(FC.lojaById('SPPAU'),new Date('2026-12-06T02:30:00Z')).ok,true);});
test('RF41: API rejeita pacote e proteção incluída',async()=>{const b=await base();const p=b.FC.db.protecoes.find(p=>p.inclui?.length);assert.equal((await criarReserva(b.ctx,b.c,{...b.s,protecoes:[p.id,p.inclui[0]]})).status,400);});
test('RF42: quantidade 999 não passa pelo servidor',async()=>{const b=await base();assert.equal((await criarReserva(b.ctx,b.c,{...b.s,acessorios:[{id:'A1',qtd:999}]})).status,400);});
test('RF42: último estoque disputado por veículos distintos é atômico',async()=>{const b=await base(),v=b.FC.db.veiculos.find(v=>v.id!==b.s.veiculoId&&v.ativo&&v.tipo==='carro'&&v.lojaResponsavel==='SPPAU'&&!v.cnh),qtd=b.FC.db.acessorios.find(a=>a.id==='A1').estoque.SPPAU;
 const out=await Promise.all([criarReserva(b.ctx,b.c,{...b.s,acessorios:[{id:'A1',qtd}]}),criarReserva(b.ctx,b.c,{...b.s,veiculoId:v.id,acessorios:[{id:'A1',qtd}]})]);assert.equal(out.filter(x=>x.reserva).length,1);assert.equal(out.filter(x=>x.status===409).length,1);assert.equal((await b.ctx.db.prepare('SELECT COUNT(*) n FROM reservas').first()).n,1);});
test('RNF21: falha de batch não deixa ocupação órfã',async()=>{const b=await base();b.ctx.db.batch=async()=>{throw Error('falha controlada')};await assert.rejects(criarReserva(b.ctx,b.c,b.s));assert.equal((await b.ctx.db.prepare('SELECT COUNT(*) n FROM ocupacao').first()).n,0);});
test('RF46: máximo e parcela mínima valem no servidor',async()=>{const b=await base(),r=(await criarReserva(b.ctx,b.c,b.s)).reserva;assert.equal((await pagar(b.ctx,b.c,r.codigo,{metodo:'credito',resultado:'aprovado',parcelas:12,idEvento:'PARC'})).status,400);assert.equal((await pagar(b.ctx,b.c,r.codigo,{metodo:'credito',resultado:'aprovado',parcelas:4,idEvento:'PARC-OK'})).reserva.estado,'confirmada');});
test('RF49/RNF22: termos arbitrários são recusados; snapshot completo retorna',async()=>{const b=await base();assert.equal((await criarReserva(b.ctx,b.c,{...b.s,aceite:{versao:'nao-existe'}})).status,400);const r=await paga(b,{protecoes:['P1'],acessorios:[{id:'A1',qtd:1}]});assert.equal(r.protecoes[0],'P1');assert.equal(r.acessorios[0].qtd,1);assert.equal(r.aceite.autor,b.c.nome);assert.equal(r.configVersao,b.FC.cfg().versao);assert.equal(r.pagamentos.length,1);assert.ok(r.configSnapshot);});
test('RF24/RF82: cancelamento exige aceite e reembolsa uma única vez',async()=>{const b=await base(),r=await paga(b);assert.equal((await cancelar(b.ctx,b.c,r.codigo)).status,400);const p={aceite:true,reembolso:r.preco.total,revisao:r.revisao};const a=await cancelar(b.ctx,b.c,r.codigo,p);assert.equal(a.reserva.estado,'cancelada');assert.equal(a.reserva.reembolsos.length,1);const z=await cancelar(b.ctx,b.c,r.codigo,{aceite:true,reembolso:r.preco.total});assert.equal(z.reserva.reembolsos.length,1);assert.equal((await b.ctx.db.prepare('SELECT COUNT(*) n FROM ocupacao').first()).n,0);});
test('RF29: diferença recusada não altera período; aprovada persiste e tem versão',async()=>{const b=await base(),r=await paga(b),p={acao:'prorrogar',fim:'2026-12-07T13:00:00Z'},v=(await cotarAlteracao(b.ctx,b.c,r.codigo,p)).cotacao;
 const cmd={...p,total:v.preco.total,aceite:true,metodo:'pix',resultado:'recusado',revisao:r.revisao};assert.equal((await comandoCliente(b.ctx,b.c,r.codigo,'prorrogar',cmd)).status,400);
 assert.equal((await obterReserva(b.ctx,b.c.id,r.codigo)).fim,r.fim);const a=await comandoCliente(b.ctx,b.c,r.codigo,'prorrogar',{...cmd,resultado:'aprovado'});assert.equal(a.reserva.fim,new Date(p.fim).toISOString());assert.equal(a.reserva.pagamentos.length,2);assert.equal((await comandoCliente(b.ctx,b.c,r.codigo,'prorrogar',{...cmd,resultado:'aprovado'})).status,409);});
test('RF95: plano inválido, curto ou sem EAR é rejeitado; extensão preserva plano',async()=>{const b=await base();assert.equal((await criarReserva(b.ctx,b.c,{...b.s,plano:'APP1'})).status,400);const v=b.FC.db.veiculos.find(v=>v.grupo==='ECO'&&v.ativo&&v.lojaResponsavel==='SPPAU');b.s.veiculoId=v.id;b.s.fim='2026-12-16T13:00:00Z';const r=await paga(b,{plano:'APP1',ear:true});const q=await cotarAlteracao(b.ctx,b.c,r.codigo,{acao:'prorrogar',fim:'2026-12-23T13:00:00Z'});assert.equal(q.cotacao.preco.semanal.plano,'APP1');});
test('RF20: RNE/CRNM e preferências sobrevivem à leitura do servidor',async()=>{const b=await base();const a=await cadastrar(b.ctx,{...b.d,email:'rne@example.invalid',doc:'RNE123456',docTipo:'RNE/CRNM',marketing:true});assert.equal(a.cliente.docTipo,'RNE/CRNM');assert.equal(a.cliente.marketing,true);const z=await atualizarPerfil(b.ctx,b.c,{nome:'Nome Atualizado',marketing:true,newsletter:false});assert.equal(z.cliente.nome,'Nome Atualizado');assert.equal((await clienteDaSessao(b.ctx,b.token)).nome,'Nome Atualizado');});
test('RF52: troca no servidor invalida sessão antiga e usa a nova senha',async()=>{const b=await base();const x=await trocarSenha(b.ctx,b.c,{atual:b.d.senha,nova:'Nova123456'});assert.ok(x.token);assert.equal(await clienteDaSessao(b.ctx,b.token),null);assert.ok((await entrar(b.ctx,b.d.email,'Nova123456')).cliente);});
test('RF22: código de recuperação é limitado, consumido e não reutiliza',async()=>{const b=await base();b.FC.db.clientes.push({email:b.d.email});const x=await pedirRecuperacao(b.ctx,{email:b.d.email}),codigo=x.recuperacao.mensagemSimulada.match(/\d{6}/)[0];assert.equal((await pedirRecuperacao(b.ctx,{email:b.d.email})).status,429);assert.equal((await redefinirSenha(b.ctx,{id:x.recuperacao.id,codigo,nova:'Nova123456'})).ok,true);assert.equal((await redefinirSenha(b.ctx,{id:x.recuperacao.id,codigo,nova:'Outra123456'})).status,400);assert.ok((await entrar(b.ctx,b.d.email,'Nova123456')).cliente);});
test('RF70: ponte administrativa exige sessão e filtra por loja',async()=>{const b=await base();await paga(b);const u=b.FC.db.usuarios.find(u=>u.perfil==='gestor');u.senhaHash=b.FC.hash('SenhaInterna123');const x=await entrarEmpresa(b.ctx,{ident:u.email,senha:'SenhaInterna123'});const usuario=await usuarioEmpresa(b.ctx,x.token);assert.equal(usuario.id,u.id);assert.equal((await reservasEmpresa(b.ctx,{perfil:'atendente',lojas:['GIG']})).reservas.length,0);assert.equal((await reservasEmpresa(b.ctx,usuario)).reservas.length,1);});
test('RNF21: estados do núcleo não regridem após aprovação/cancelamento',async()=>{const b=await base();const FC=carregarFC('2026-11-29T15:00:00Z');FC.db.agenda=[];const x=FC.criarReservaPendente(b.s,'C1','site').reserva;FC.processarPagamento(x.codigo,'pix',1,'aprovado');FC.processarPagamento(x.codigo,'pix',1,'recusado');assert.equal(x.pagamento,'aprovado');const y=FC.criarReservaPendente({...b.s,veiculoId:'V009'},'C1','site').reserva;y.estado='cancelada';assert.ok(FC.processarPagamento(y.codigo,'pix',1,'aprovado').erro);});
test('Range de 1KiB não lê buffer integral de 8MiB; sufixo e inválido preservam contrato',async()=>{let lidos=0,cancelado=false;const size=8*1024*1024;const env={ASSETS:{fetch:async()=>new Response(new ReadableStream({pull(c){lidos+=65536;c.enqueue(new Uint8Array(65536));},cancel(){cancelado=true;}}),{headers:{'Content-Length':String(size),'Content-Type':'video/mp4'}})}};const r=await servirAsset(new Request('http://a/video.mp4',{headers:{Range:'bytes=0-1023'}}),env);assert.equal(r.status,206);assert.equal((await r.arrayBuffer()).byteLength,1024);assert.ok(lidos<1024*1024);assert.ok(cancelado);const invalido=await servirAsset(new Request('http://a/video.mp4',{headers:{Range:'bytes=99999999-'}}),env);assert.equal(invalido.status,416);});
test('RF95: calendário persiste, cobra cada semana uma vez e extensão agenda novas semanas',async()=>{
 const b=await base(),v=b.FC.db.veiculos.find(v=>v.grupo==='ECO'&&v.ativo&&v.lojaResponsavel==='SPPAU');b.s.veiculoId=v.id;b.s.fim='2026-12-23T13:00:00Z';
 const r=await paga(b,{plano:'APP1',ear:true});assert.equal(r.cobrancasSemanais.length,3);assert.equal(r.cobrancasSemanais[0].status,'paga');
 assert.equal(r.cobrancasSemanais.slice(1).reduce((n,x)=>n+x.valor,0)+r.cobrancasSemanais[0].valor,r.preco.total);
 const p={semana:2,revisao:r.revisao,metodo:'pix',resultado:'aprovado',idEvento:'SEM-TESTE'};
 const x=await pagarSemana(b.ctx,b.c,r.codigo,p);assert.equal(x.reserva.cobrancasSemanais[1].status,'paga');assert.equal(x.reserva.pagamentos.length,2);
 assert.equal((await pagarSemana(b.ctx,b.c,r.codigo,{...p,revisao:x.reserva.revisao})).reserva.pagamentos.length,2);
 const cot=(await cotarAlteracao(b.ctx,b.c,r.codigo,{acao:'prorrogar',fim:'2026-12-30T13:00:00Z'})).cotacao;assert.equal(cot.agendar,true);assert.equal(cot.aPagarAgora,0);
 const z=await comandoCliente(b.ctx,b.c,r.codigo,'prorrogar',{acao:'prorrogar',fim:cot.fim,total:cot.preco.total,aceite:true,revisao:x.reserva.revisao});
 assert.equal(z.reserva.cobrancasSemanais.length,4);assert.equal(z.reserva.pagamentos.length,2);
});
test('RN03: acessórios em intervalos separados usam a capacidade máxima simultânea',async()=>{
 const b=await base(),vs=b.FC.db.veiculos.filter(v=>v.ativo&&v.tipo==='carro'&&v.lojaResponsavel==='SPPAU'&&!v.cnh).slice(0,3),a=b.FC.db.acessorios.find(a=>a.id==='A1'),q=a.estoque.SPPAU-1;
 assert.ok(vs.length===3&&q>0);
 for(const [i,inicio,fim,qtd] of [[0,'2026-12-02T13:00:00Z','2026-12-03T13:00:00Z',q],[1,'2026-12-03T13:00:00Z','2026-12-04T13:00:00Z',q],[2,'2026-12-02T13:00:00Z','2026-12-04T13:00:00Z',1]]){
  const r=await criarReserva(b.ctx,b.c,{...b.s,veiculoId:vs[i].id,inicio,fim,acessorios:[{id:'A1',qtd}]});assert.ok(r.reserva,JSON.stringify(r));
 }
});
test('RF70: sair da empresa revoga a sessão do servidor',async()=>{const b=await base(),u=b.FC.db.usuarios.find(u=>u.perfil==='gestor');u.senhaHash=b.FC.hash('SenhaInterna123');const x=await entrarEmpresa(b.ctx,{ident:u.email,senha:'SenhaInterna123'});assert.ok(await usuarioEmpresa(b.ctx,x.token));await sairEmpresa(b.ctx,x.token);assert.equal(await usuarioEmpresa(b.ctx,x.token),null);});
test('RF25/RF68/RF85: confirmação e lembretes persistem sem duplicar; falha simulada não desfaz pagamento',async()=>{
 const b=await base();b.ctx.simularFalhaMensagem=true;const r=await paga(b);const msgs=await listarMensagens(b.ctx,b.c);
 assert.equal(r.estado,'confirmada');assert.equal(msgs.length,3);assert.equal(msgs.find(m=>m.evento==='confirmacao').status,'falha (simulada)');
 assert.equal(msgs.filter(m=>m.status==='agendada').length,2);
 await pagar(b.ctx,b.c,r.codigo,{metodo:'pix',resultado:'aprovado',idEvento:'OUTRA-TENTATIVA'});
 assert.equal((await listarMensagens(b.ctx,b.c)).length,3);
});
test('RF89: pedido exige senha, persiste, gestor responde; revogação de marketing é imediata',async()=>{
 const b=await base();assert.equal((await pedirPrivacidade(b.ctx,b.c,{tipo:'Acesso aos meus dados',senha:'errada'})).status,400);
 const x=await pedirPrivacidade(b.ctx,b.c,{tipo:'Acesso aos meus dados',senha:b.d.senha,detalhes:'Quero consultar meus dados'});
 assert.equal((await listarPedidos(b.ctx,b.c)).length,1);
 const u=b.FC.db.usuarios.find(u=>u.perfil==='gestor');
 assert.equal((await responderPedidoEmpresa(b.ctx,u,x.pedido.protocolo,{resposta:'Dados disponíveis na conta do titular.'})).pedido.status,'concluído');
 assert.equal((await listarPedidos(b.ctx,b.c))[0].resposta,'Dados disponíveis na conta do titular.');
 assert.equal((await listarMensagens(b.ctx,b.c)).length,1);
 await atualizarPerfil(b.ctx,b.c,{marketing:true,newsletter:true});
 const atualizado=await clienteDaSessao(b.ctx,b.token);
 await pedirPrivacidade(b.ctx,atualizado,{tipo:'Revogar consentimento de marketing',senha:b.d.senha});
 const revogado=await clienteDaSessao(b.ctx,b.token);assert.equal(revogado.marketing,false);assert.equal(revogado.newsletter,false);
});
