const test = require("node:test");
const assert = require("node:assert/strict");
const { carregar } = require("./carregar");

test("401 sem sessão anterior preserva o rascunho do visitante", () => {
  const FC = carregar(["dados.js", "nucleo.js"]);
  FC.db.rascunho = { veiculoId: "V009", step: 2 };
  FC.esquecerClienteServidor();
  assert.deepEqual(FC.db.rascunho, { veiculoId: "V009", step: 2 });
});

test("logout de sessão do servidor limpa o rascunho privado", () => {
  const FC = carregar(["dados.js", "nucleo.js"]);
  FC.db.rascunho = { veiculoId: "V009", step: 2 };
  FC.db.clientes[0].servidor = true;
  FC.db.sessao.clienteId = FC.db.clientes[0].id;
  FC.esquecerClienteServidor();
  assert.equal(FC.db.rascunho, null);
});
