// Regressões da auditoria de segurança (security-audit, 30/11/2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import {abrirBanco} from './db-sqlite.mjs';
import {carregarFC,contexto} from './fc-servidor.mjs';
import {cadastrar,entrar,pedirRecuperacao} from '../server/contas.mjs';
import {prepararFC,criarReserva,pagar} from '../server/reservas.mjs';
import {cotarAlteracao,comandoCliente,pagoLiquido} from '../server/pos-venda.mjs';
import {reservasEmpresa} from '../server/empresa.mjs';
import {pedirPrivacidade} from '../server/comunicacoes.mjs';

let seq=0;
async function base(extra={}){
  const FC=carregarFC('2026-11-29T15:00:00Z');prepararFC(FC);const ctx=contexto(abrirBanco(),FC,'2026-11-29T15:00:00Z');ctx.iteracoes=1000;ctx.simularMensagens=true;
  const d={nome:'Pessoa Seguranca',email:'seg'+(++seq)+'@example.invalid',docTipo:'Passaporte',doc:'SEG-'+seq,telefone:'00000000000',senha:'Teste12345',...extra};
  const a=await cadastrar(ctx,d);assert.ok(a.cliente,JSON.stringify(a));
  const v=FC.db.veiculos.find(v=>v.ativo&&v.tipo==='carro'&&v.lojaResponsavel==='SPPAU'&&!v.cnh);
  const s={veiculoId:v.id,lojaRetirada:'SPPAU',lojaDevolucao:'SPPAU',inicio:'2026-12-02T13:00:00Z',fim:'2026-12-05T13:00:00Z',condutorPrincipal:{proprio:true,cnh:{categoria:'B',validade:'2030-01-01',restricoes:[]}},aceite:{versao:FC.db.termosVersao}};
  return {ctx,FC,c:a.cliente,s,d};
}

test('recuperação: conta comum nunca recebe o código na resposta', async()=>{
  const b=await base();const x=await pedirRecuperacao(b.ctx,{email:b.d.email});
  assert.equal(x.recuperacao.mensagemSimulada,undefined);assert.doesNotMatch(JSON.stringify(x),/\d{6}/);
});

test('login: variações do mesmo CPF dividem o bloqueio; login não bloqueia a recuperação', async()=>{
  const b=await base({docTipo:'CPF',doc:'529.982.247-25'});
  for(let i=0;i<5;i++)assert.equal((await entrar(b.ctx,'529.982.247-25','errada1')).status,401);
  assert.equal((await entrar(b.ctx,'52998224725x','Teste12345')).status,429);
  for(let i=0;i<5;i++)await entrar(b.ctx,'rec:'+b.d.email,'errada1');
  assert.ok((await pedirRecuperacao(b.ctx,{email:b.d.email})).recuperacao);
});

test('reserva: ano de 5 dígitos e período longo são recusados', async()=>{
  const b=await base();
  assert.equal((await criarReserva(b.ctx,b.c,{...b.s,fim:'+010000-01-01T13:00:00.000Z'})).status,400);
  assert.equal((await criarReserva(b.ctx,b.c,{...b.s,fim:'2028-12-05T13:00:00Z'})).status,400);
});

test('cupom: bloqueio vencido sem pagamento não consome a cota', async()=>{
  const b=await base();assert.ok((await criarReserva(b.ctx,b.c,{...b.s,cupom:'BEMVINDO10'})).reserva);
  b.ctx.avancar((b.FC.cfg().holdMin+1)*60000);
  assert.ok((await criarReserva(b.ctx,b.c,{...b.s,inicio:'2026-12-10T13:00:00Z',fim:'2026-12-12T13:00:00Z',cupom:'BEMVINDO10'})).reserva);
  assert.equal(b.FC.db.cupons.find(c=>c.codigo==='BEMVINDO10').usos,b.FC._usosBase.BEMVINDO10);
});

test('plano semanal encurtado não devolve a semana já devida', async()=>{
  const b=await base(),v=b.FC.db.veiculos.find(v=>v.grupo==='ECO'&&v.ativo&&v.lojaResponsavel==='SPPAU');
  const a=await criarReserva(b.ctx,b.c,{...b.s,veiculoId:v.id,fim:'2026-12-16T13:00:00Z',plano:'APP1',ear:true});assert.ok(a.reserva,JSON.stringify(a));
  const r=(await pagar(b.ctx,b.c,a.reserva.codigo,{metodo:'pix',resultado:'aprovado',idEvento:'PL-'+(++seq)})).reserva;
  const q=(await cotarAlteracao(b.ctx,b.c,r.codigo,{acao:'alterar',fim:'2026-12-09T13:00:00Z'})).cotacao;assert.ok(q.diferenca<0);
  const x=await comandoCliente(b.ctx,b.c,r.codigo,'alterar',{fim:'2026-12-09T13:00:00Z',aceite:true,total:q.preco.total,revisao:r.revisao});assert.ok(x.reserva,JSON.stringify(x));
  assert.ok(pagoLiquido(x.reserva)>=q.preco.agora-0.01);assert.equal(x.reserva.cobrancasSemanais.length,1);assert.equal(x.reserva.cobrancasSemanais[0].status,'paga');
});

test('empresa: perfil frota não recebe documento, contato, LGPD nem mensagens', async()=>{
  const b=await base({docTipo:'CPF',doc:'390.533.447-05'});
  const a=await criarReserva(b.ctx,b.c,b.s);await pagar(b.ctx,b.c,a.reserva.codigo,{metodo:'pix',resultado:'aprovado',idEvento:'FR-'+(++seq)});
  await pedirPrivacidade(b.ctx,b.c,{tipo:'Acesso aos meus dados',senha:b.d.senha,detalhes:'TESTE-SENSIVEL'});
  const frota=b.FC.db.usuarios.find(u=>u.perfil==='frota'),x=await reservasEmpresa(b.ctx,frota);
  assert.ok(x.reservas.length>=1);assert.equal(x.clientes[0].doc,undefined);assert.equal(x.clientes[0].email,undefined);
  assert.deepEqual(x.pedidos,[]);assert.deepEqual(x.mensagens,[]);
  const atendente=b.FC.db.usuarios.find(u=>u.perfil==='atendente');const at=await reservasEmpresa(b.ctx,atendente);assert.equal(at.clientes[0].doc,'390.533.447-05');assert.equal(at.pedidos.length,1);
});
