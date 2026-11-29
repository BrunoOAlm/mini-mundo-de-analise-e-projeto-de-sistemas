// API JSON do site do cliente em /api/* (RNF05, RNF09, RNF17, RNF18, RNF32).
import { cadastrar, entrar, sair, clienteDaSessao, perfilPublico } from "./contas.mjs";
import { criarReserva, listarReservas, obterReserva, ocupados, pagar, cancelar } from "./reservas.mjs";
import { atualizarPerfil, trocarSenha, pedirRecuperacao, redefinirSenha } from "./contas.mjs";
import { cotarAlteracao, comandoCliente, pagarSemana } from "./pos-venda.mjs";
import { entrarEmpresa, sairEmpresa, usuarioEmpresa, reservasEmpresa, atualizarReservaEmpresa, responderPedidoEmpresa } from "./empresa.mjs";
import { listarMensagens, listarPedidos, pedirPrivacidade } from "./comunicacoes.mjs";

const COOKIE = "fc_sessao";
const MAX_AGE = 30 * 86400;

function json(status, corpo, extra) {
  const h = new Headers({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  if (extra) for (const [k, v] of Object.entries(extra)) h.append(k, v);
  return new Response(JSON.stringify(corpo), { status, headers: h });
}
const erro = (status, msg, campos) => json(status, campos ? { erro: msg, campos } : { erro: msg });
const cookieSessao = (token) => COOKIE + "=" + token + "; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=" + MAX_AGE;
const cookieApagar = COOKIE + "=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0";

function lerCookie(req) {
  const m = /(?:^|;\s*)fc_sessao=([^;]+)/.exec(req.headers.get("Cookie") || "");
  return m ? m[1] : null;
}
function resultado(r, okStatus, chave) {
  if (r.erro) return erro(r.status || 400, r.erro, r.campos);
  const corpo = { [chave]: r[chave] }; if (r.msg) corpo.msg = r.msg; if (r.duplicado) corpo.duplicado = true;
  return json(okStatus, corpo);
}

export async function tratarApi(req, ctx) {
  try {
    const url = new URL(req.url), caminho = url.pathname.replace(/\/+$/, ""), metodo = req.method;
    if (metodo === "POST") {
      // contra CSRF: só JSON e só da própria origem
      const tipo = (req.headers.get("Content-Type") || "").toLowerCase();
      const origem = req.headers.get("Origin");
      if (tipo.indexOf("application/json") !== 0 || (origem && origem !== url.origin) || (!origem && req.headers.get("Sec-Fetch-Site") === "cross-site"))
        return erro(403, "Requisição recusada.");
    }
    if (Number(req.headers.get("Content-Length")) > 200000) return erro(413,"Pedido muito grande.");
    const raw = metodo === "POST" ? await req.text() : "";
    if(raw.length>200000)return erro(413,"Pedido muito grande.");
    let corpo=null;
    if(metodo==="POST"){try{corpo=JSON.parse(raw);}catch{return erro(400,"JSON inválido.");}if(!corpo||Array.isArray(corpo)||typeof corpo!=="object")return erro(400,"Informe um objeto JSON.");}
    const token = lerCookie(req);

    if(metodo==="POST"&&caminho==="/api/recuperar"){
      const r=await pedirRecuperacao(ctx,corpo);return r.erro?erro(r.status||400,r.erro):json(200,r);
    }
    if(metodo==="POST"&&caminho==="/api/redefinir"){
      const r=await redefinirSenha(ctx,corpo);return r.erro?erro(r.status||400,r.erro):json(200,{ok:true});
    }
    if(caminho.startsWith("/api/empresa/")){
      if(metodo==="POST"&&caminho==="/api/empresa/login"){
        const r=await entrarEmpresa(ctx,corpo);return r.erro?erro(r.status||401,r.erro):json(200,{usuario:r.usuario},{"Set-Cookie":"fc_empresa="+r.token+"; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=28800"});
      }
      const t=/(?:^|;\s*)fc_empresa=([^;]+)/.exec(req.headers.get("Cookie")||"");
      if(metodo==="POST"&&caminho==="/api/empresa/sair"){
        await sairEmpresa(ctx,t&&t[1]);
        return json(200,{ok:true},{"Set-Cookie":"fc_empresa=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0"});
      }
      const u=await usuarioEmpresa(ctx,t&&t[1]);if(!u)return erro(401,"Entre na área da empresa para sincronizar as reservas.");
      if(metodo==="GET"&&caminho==="/api/empresa/reservas")return json(200,await reservasEmpresa(ctx,u));
      const pedido=/^\/api\/empresa\/privacidade\/(LGPD-[A-Z0-9-]{4,30})$/.exec(caminho);
      if(pedido&&metodo==="POST")return resultado(await responderPedidoEmpresa(ctx,u,pedido[1],corpo),200,"pedido");
      const m=/^\/api\/empresa\/reservas\/([A-Z0-9-]{4,20})$/.exec(caminho);
      if(m&&metodo==="POST")return resultado(await atualizarReservaEmpresa(ctx,u,m[1],corpo),200,"reserva");
      return erro(404,"Rota não encontrada.");
    }

    if (metodo === "POST" && caminho === "/api/cadastro") {
      const r = await cadastrar(ctx, corpo || {});
      if (r.erro) return erro(r.status || 400, r.erro, r.campos);
      return json(201, { cliente: perfilPublico(r.cliente) }, { "Set-Cookie": cookieSessao(r.token) });
    }
    if (metodo === "POST" && caminho === "/api/login") {
      const r = await entrar(ctx, corpo && corpo.ident, corpo && corpo.senha);
      if (r.erro) return erro(r.status || 401, r.erro);
      return json(200, { cliente: perfilPublico(r.cliente) }, { "Set-Cookie": cookieSessao(r.token) });
    }
    if (metodo === "POST" && caminho === "/api/sair") {
      await sair(ctx, token);
      return json(200, { ok: true }, { "Set-Cookie": cookieApagar });
    }
    if (metodo === "GET" && caminho === "/api/ocupacao") {
      const ini = new Date(url.searchParams.get("inicio")), fim = new Date(url.searchParams.get("fim"));
      if (isNaN(ini) || isNaN(fim) || fim <= ini) return erro(400, "Período inválido.");
      return json(200, { ocupados: await ocupados(ctx, ini, fim) });
    }

    // daqui em diante, só com sessão
    const cliente = await clienteDaSessao(ctx, token);
    if (metodo === "GET" && caminho === "/api/eu") {
      if (!cliente) return json(401, { erro: "Sessão encerrada. Entre novamente." }, token ? { "Set-Cookie": cookieApagar } : null);
      return json(200, { cliente: perfilPublico(cliente) });
    }
    if(metodo==="POST"&&(caminho==="/api/perfil"||caminho==="/api/senha")){
      if(!cliente)return erro(401,"Entre na sua conta.");
      const r=caminho==="/api/perfil"?await atualizarPerfil(ctx,cliente,corpo):await trocarSenha(ctx,cliente,corpo);
      return r.erro?erro(r.status||400,r.erro,r.campos):json(200,{cliente:r.cliente},r.token?{"Set-Cookie":cookieSessao(r.token)}:null);
    }
    if(caminho==="/api/mensagens"&&metodo==="GET"){
      if(!cliente)return erro(401,"Entre na sua conta.");
      return json(200,{mensagens:await listarMensagens(ctx,cliente)});
    }
    if(caminho==="/api/privacidade"){
      if(!cliente)return erro(401,"Entre na sua conta.");
      if(metodo==="GET")return json(200,{pedidos:await listarPedidos(ctx,cliente)});
      if(metodo==="POST"){
        const r=await pedirPrivacidade(ctx,cliente,corpo);
        return r.erro?erro(r.status||400,r.erro):json(201,r);
      }
    }
    if (caminho === "/api/reservas" || caminho.indexOf("/api/reservas/") === 0) {
      if (!cliente) return erro(401, "Entre na sua conta para continuar.");
      if (metodo === "GET" && caminho === "/api/reservas") return json(200, { reservas: await listarReservas(ctx, cliente.id) });
      if (metodo === "POST" && caminho === "/api/reservas") return resultado(await criarReserva(ctx, cliente, corpo || {}), 201, "reserva");
      const m = /^\/api\/reservas\/([A-Z0-9-]{4,20})(\/pagamento|\/cancelar)?$/.exec(caminho);
      if (m && metodo === "GET" && !m[2]) {
        const r = await obterReserva(ctx, cliente.id, m[1]);
        return r ? json(200, { reserva: r }) : erro(404, "Reserva não encontrada.");
      }
      if (m && metodo === "POST" && m[2] === "/pagamento") return resultado(await pagar(ctx, cliente, m[1], corpo || {}), 200, "reserva");
      if (m && metodo === "POST" && m[2] === "/cancelar") return resultado(await cancelar(ctx, cliente, m[1],corpo), 200, "reserva");
      const pv=/^\/api\/reservas\/([A-Z0-9-]{4,20})\/(cotar|alterar|prorrogar|checkin|avaliar|contestar|semana)$/.exec(caminho);
      if(pv&&metodo==="POST"){
        const r=pv[2]==="cotar"?await cotarAlteracao(ctx,cliente,pv[1],corpo):pv[2]==="semana"?await pagarSemana(ctx,cliente,pv[1],corpo):await comandoCliente(ctx,cliente,pv[1],pv[2],corpo);
        return r.erro?erro(r.status||400,r.erro,r.campos):json(200,r);
      }
    }
    return erro(404, "Rota não encontrada.");
  } catch (e) {
    console.error("api", e && e.stack || e);
    return erro(500, "Erro interno. Tente novamente em instantes.");
  }
}
