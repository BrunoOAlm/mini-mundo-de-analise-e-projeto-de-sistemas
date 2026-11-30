// Contas de cliente e sessão (RF20, RF22, RNF06, RNF09, RNF32). ctx = { db, FC, agora: () => Date }
import { hashSenha, confereSenha, novoToken, sha256hex } from "./cripto.mjs";
import { limparCnh } from "./reservas.mjs";

const ERRO_LOGIN = "E-mail/CPF ou senha incorretos.";
const SESSAO_DIAS = 30;

function soDigitos(s) { return String(s || "").replace(/\D/g, ""); }
function iso(d) { return new Date(d).toISOString(); }

export function linhaParaCliente(l) {
  if (!l) return null;
  return { id: l.id, nome: l.nome, email: l.email, docTipo: l.doc_tipo, doc: l.doc, telefone: l.telefone, nascimento: l.nascimento,
    ...JSON.parse(l.preferencias_json || "{}"), cnh: l.cnh_json ? JSON.parse(l.cnh_json) : null, criadoEm: l.criado_em, senha_hash: l.senha_hash };
}

export function perfilPublico(c) {
  if (!c) return null;
  const { senha_hash, ...resto } = c;
  return resto;
}

async function abrirSessao(ctx, clienteId) {
  const token = novoToken();
  const expira = iso(ctx.agora().getTime() + SESSAO_DIAS * 86400000);
  await ctx.db.prepare("INSERT INTO sessoes (token_hash, cliente_id, expira_em) VALUES (?, ?, ?)").bind(await sha256hex(token), clienteId, expira).run();
  return token;
}

export async function cadastrar(ctx, d) {
  const FC = ctx.FC, cfg = FC.cfg(), campos = {};
  const nome = String(d.nome || "").trim(), email = String(d.email || "").trim().toLowerCase();
  const docTipo = ["CPF", "Passaporte", "RNE/CRNM"].includes(d.docTipo) ? d.docTipo : "CPF";
  let doc = String(d.doc || "").trim();
  if (nome.length < 3) campos.nome = "Informe o nome completo.";
  if (!FC.emailValido(email)) campos.email = "E-mail inválido.";
  if (docTipo === "CPF") { if (!FC.cpfValido(doc)) campos.doc = "CPF inválido."; else doc = FC.mascaraCPF(soDigitos(doc)); }
  else if (doc.length < 5 || doc.length > 40) campos.doc = "Número de documento inválido.";
  if (String(d.senha || "").length < (cfg.senhaMin || 8)) campos.senha = "A senha precisa ter no mínimo " + (cfg.senhaMin || 8) + " caracteres.";
  if (soDigitos(d.telefone).length < 10) campos.telefone = "Celular inválido.";
  if (Object.keys(campos).length) return { erro: "Corrija os campos destacados.", campos, status: 400 };

  const ja = await ctx.db.prepare("SELECT email, doc FROM clientes WHERE email = ? OR doc = ?").bind(email, doc).all();
  for (const l of ja.results) {
    if (l.email === email) campos.email = "Já existe uma conta com este e-mail.";
    if (l.doc === doc) campos.doc = "Já existe uma conta com este documento.";
  }
  if (Object.keys(campos).length) return { erro: "Já existe uma conta com estes dados.", campos, status: 409 };

  const id = "CL" + novoToken().slice(0, 10).toUpperCase().replace(/[^A-Z0-9]/g, "X");
  const linha = { id, nome, email, doc_tipo: docTipo, doc, telefone: String(d.telefone || "").trim(), nascimento: d.nascimento || null,
    cnh_json: d.cnh && limparCnh(d.cnh).categoria ? JSON.stringify(limparCnh(d.cnh)) : null, senha_hash: await hashSenha(d.senha, ctx.iteracoes), criado_em: iso(ctx.agora()) };
  await ctx.db.prepare("INSERT INTO clientes (id, nome, email, doc_tipo, doc, telefone, nascimento, cnh_json, senha_hash, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(linha.id, linha.nome, linha.email, linha.doc_tipo, linha.doc, linha.telefone, linha.nascimento, linha.cnh_json, linha.senha_hash, linha.criado_em).run();
  linha.preferencias_json = JSON.stringify({ marketing: !!d.marketing, newsletter: !!d.newsletter });
  await ctx.db.prepare("UPDATE clientes SET preferencias_json=? WHERE id=?").bind(linha.preferencias_json,id).run();
  return { cliente: linhaParaCliente(linha), token: await abrirSessao(ctx, id) };
}

export async function atualizarPerfil(ctx, c, d) {
  const nome=String(d.nome ?? c.nome).trim(),email=String(d.email ?? c.email).trim().toLowerCase(),telefone=String(d.telefone ?? c.telefone).trim();
  const campos={};
  if(nome.length<3||nome.length>120)campos.nome="Informe o nome completo (até 120 caracteres).";
  if(!ctx.FC.emailValido(email)||email.length>254)campos.email="E-mail inválido.";
  if(soDigitos(telefone).length<10||telefone.length>30)campos.telefone="Celular inválido.";
  const outro=await ctx.db.prepare("SELECT id FROM clientes WHERE email=? AND id<>?").bind(email,c.id).first();
  if(outro)campos.email="Este e-mail já está cadastrado.";
  let cnh=c.cnh;
  if(d.cnh!==undefined){cnh=limparCnh(d.cnh);if(!cnh?.categoria||!cnh.validade)campos.cnh="Informe categoria e validade.";}
  if(Object.keys(campos).length)return {erro:"Corrija os campos destacados.",campos,status:400};
  const prefs={marketing:d.marketing===undefined?!!c.marketing:!!d.marketing,newsletter:d.newsletter===undefined?!!c.newsletter:!!d.newsletter};
  await ctx.db.prepare("UPDATE clientes SET nome=?,email=?,telefone=?,cnh_json=?,preferencias_json=? WHERE id=?")
    .bind(nome,email,telefone,cnh?JSON.stringify(cnh):null,JSON.stringify(prefs),c.id).run();
  return {cliente:perfilPublico({...c,nome,email,telefone,cnh,...prefs})};
}

function senhaValida(ctx, senha){return typeof senha==="string" && senha.length>=(ctx.FC.cfg().senhaMin||8) && senha.length<=128 && /[a-zA-Z]/.test(senha) && /\d/.test(senha);}
export async function trocarSenha(ctx,c,d){
  if(!await confereSenha(String(d.atual||""),c.senha_hash))return {erro:"Senha atual incorreta.",status:400};
  if(!senhaValida(ctx,d.nova))return {erro:"Use letras e números na nova senha, com pelo menos oito caracteres.",status:400};
  const hash=await hashSenha(d.nova,ctx.iteracoes);
  await ctx.db.batch([ctx.db.prepare("UPDATE clientes SET senha_hash=? WHERE id=?").bind(hash,c.id),ctx.db.prepare("DELETE FROM sessoes WHERE cliente_id=?").bind(c.id)]);
  return {cliente:perfilPublico(c),token:await abrirSessao(ctx,c.id)};
}
export async function pedirRecuperacao(ctx,d){
  const email=String(d.email||"").trim().toLowerCase(),id=novoToken(),agora=ctx.agora().getTime();
  const c=await ctx.db.prepare("SELECT id FROM clientes WHERE email=?").bind(email).first();
  const t=await ctx.db.prepare("SELECT n,ate FROM tentativas WHERE ident=?").bind("rec:"+email).first();
  if(t?.ate>agora)return {erro:"Aguarde antes de pedir outro código.",status:429};
  await ctx.db.prepare("INSERT INTO tentativas(ident,n,ate) VALUES(?,1,?) ON CONFLICT(ident) DO UPDATE SET ate=excluded.ate").bind("rec:"+email,agora+60000).run();
  const codigo=String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,"0");
  if(c)await ctx.db.batch([ctx.db.prepare("UPDATE recuperacoes SET usado=1 WHERE cliente_id=?").bind(c.id),ctx.db.prepare("INSERT INTO recuperacoes(id,cliente_id,codigo_hash,expira_em) VALUES(?,?,?,?)").bind(id,c.id,await sha256hex(id+codigo),iso(agora+(ctx.FC.cfg().codigoValidadeMin||10)*60000))]);
  // a caixa simulada só mostra o código das contas de exemplo públicas (seed de dados.js); para as demais o código nunca sai na resposta
  const demo=ctx.simularMensagens&&c&&ctx.FC.db.clientes.some(x=>x.email===email);
  return {recuperacao:{id,msg:"Se o e-mail estiver cadastrado, o código será enviado.",...(demo?{mensagemSimulada:"Código de uso único: "+codigo+". Ambiente acadêmico, envio simulado."}:{})}};
}
export async function redefinirSenha(ctx,d){
  const rec=await ctx.db.prepare("SELECT * FROM recuperacoes WHERE id=?").bind(String(d.id||"")).first();
  if(!rec||rec.usado||rec.expira_em<=iso(ctx.agora())||rec.tentativas>=5)return {erro:"Código inválido, expirado ou já utilizado.",status:400};
  if(await sha256hex(rec.id+String(d.codigo||""))!==rec.codigo_hash){await ctx.db.prepare("UPDATE recuperacoes SET tentativas=tentativas+1 WHERE id=?").bind(rec.id).run();return {erro:"Código inválido.",status:400};}
  if(!senhaValida(ctx,d.nova))return {erro:"A nova senha deve ter letras, números e pelo menos oito caracteres.",status:400};
  // A condição garante que apenas uma redefinição consuma o código; o trigger reverte a disputa.
  const hash=await hashSenha(d.nova,ctx.iteracoes);
  try{await ctx.db.batch([ctx.db.prepare("INSERT INTO consumos_recuperacao(id) VALUES(?)").bind(rec.id),ctx.db.prepare("UPDATE recuperacoes SET usado=1 WHERE id=?").bind(rec.id),ctx.db.prepare("UPDATE clientes SET senha_hash=? WHERE id=?").bind(hash,rec.cliente_id),ctx.db.prepare("DELETE FROM sessoes WHERE cliente_id=?").bind(rec.cliente_id)]);}catch(e){if(/UNIQUE/.test(String(e)))return {erro:"Código já utilizado.",status:409};throw e;}
  return {ok:true};
}

export async function entrar(ctx, ident, senha) {
  const cfg = ctx.FC.cfg(), agoraMs = ctx.agora().getTime();
  // bloqueio pela identidade canônica (e-mail, ou CPF formatado), com prefixo próprio: variações do mesmo CPF
  // dividem o contador e o login não consegue escrever na chave "rec:" da recuperação
  const bruto = String(ident || "").trim().toLowerCase(), digitos = soDigitos(bruto);
  const chave = "login:" + (!bruto.includes("@") && digitos.length === 11 ? ctx.FC.mascaraCPF(digitos) : bruto);
  const t = (await ctx.db.prepare("SELECT n, ate FROM tentativas WHERE ident = ?").bind(chave).first()) || { n: 0, ate: 0 };
  if (t.ate > agoraMs) return { erro: "Muitas tentativas. Tente novamente em alguns minutos ou recupere sua senha.", status: 429 };
  let l = await ctx.db.prepare("SELECT * FROM clientes WHERE email = ?").bind(bruto).first();
  if (!l && !bruto.includes("@") && digitos.length === 11) l = await ctx.db.prepare("SELECT * FROM clientes WHERE doc = ?").bind(ctx.FC.mascaraCPF(digitos)).first();
  if (!l || !(await confereSenha(String(senha || ""), l.senha_hash))) {
    let n = (t.ate && t.ate <= agoraMs ? 0 : t.n) + 1, ate = 0;
    if (n >= cfg.loginMaxTentativas) { ate = agoraMs + cfg.loginBloqueioMin * 60000; n = 0; }
    await ctx.db.prepare("INSERT INTO tentativas (ident, n, ate) VALUES (?, ?, ?) ON CONFLICT(ident) DO UPDATE SET n = excluded.n, ate = excluded.ate").bind(chave, n, ate).run();
    return { erro: ERRO_LOGIN, status: 401 };
  }
  await ctx.db.prepare("DELETE FROM tentativas WHERE ident = ?").bind(chave).run();
  return { cliente: linhaParaCliente(l), token: await abrirSessao(ctx, l.id) };
}

export async function sair(ctx, token) {
  if (!token) return;
  await ctx.db.prepare("DELETE FROM sessoes WHERE token_hash = ?").bind(await sha256hex(token)).run();
}

export async function clienteDaSessao(ctx, token) {
  if (!token) return null;
  const l = await ctx.db.prepare("SELECT c.* FROM sessoes s JOIN clientes c ON c.id = s.cliente_id WHERE s.token_hash = ? AND s.expira_em > ?")
    .bind(await sha256hex(token), iso(ctx.agora())).first();
  return linhaParaCliente(l);
}

export async function gravarCnh(ctx, clienteId, cnh) {
  const limpa = limparCnh(cnh);
  if (!limpa || !limpa.categoria) return;
  await ctx.db.prepare("UPDATE clientes SET cnh_json = ? WHERE id = ? AND cnh_json IS NULL").bind(JSON.stringify(limpa), clienteId).run();
}
