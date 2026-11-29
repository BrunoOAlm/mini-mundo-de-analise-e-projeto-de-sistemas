// Instruções retornadas ao chamador para compor o mesmo batch da reserva.
export function gravarRecursos(ctx, r, expira = null) {
  const q = (sql, ...args) => ctx.db.prepare(sql).bind(...args);
  const stmts = [q("DELETE FROM ocupacao WHERE ref=?", r.codigo), q("DELETE FROM ocupacao_acessorios WHERE reserva_codigo=?", r.codigo)];
  if (!["aguardando_pagamento", "confirmada", "em_andamento"].includes(r.estado)) return stmts;
  stmts.push(q("INSERT INTO ocupacao(recurso,inicio,fim,tipo,ref,expira_em) VALUES(?,?,?,?,?,?)", "V:" + r.veiculoId, r.inicio, r.fim, expira ? "bloqueio" : "reserva", r.codigo, expira));
  if (r.motorista) stmts.push(q("INSERT INTO ocupacao(recurso,inicio,fim,tipo,ref,expira_em) VALUES(?,?,?,?,?,?)", "M:" + r.motorista, r.inicio, r.fim, expira ? "bloqueio" : "reserva", r.codigo, expira));
  for (const a of r.acessorios || []) {
    const ac = ctx.FC.db.acessorios.find(x => x.id === a.id);
    stmts.push(q("INSERT INTO estoque_acessorios(acessorio_id,loja_id,quantidade) VALUES(?,?,?) ON CONFLICT(acessorio_id,loja_id) DO UPDATE SET quantidade=excluded.quantidade", a.id, r.lojaRetirada, ac.estoque[r.lojaRetirada] || 0));
    stmts.push(q("INSERT INTO ocupacao_acessorios(reserva_codigo,acessorio_id,loja_id,inicio,fim,quantidade,expira_em) VALUES(?,?,?,?,?,?,?)", r.codigo, a.id, r.lojaRetirada, r.inicio, r.fim, a.qtd, expira));
  }
  return stmts;
}
export function erroConcorrencia(e) {
  return /CAPACIDADE|REVISAO_DESATUALIZADA|UNIQUE constraint/.test(String(e && e.message))
    ? { erro: "Os dados ou a disponibilidade mudaram. Atualize e tente novamente.", status: 409 } : null;
}
