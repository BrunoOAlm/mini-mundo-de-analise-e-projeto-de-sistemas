/* Regras usadas pelo navegador e pelo Worker; sem DOM e sem persistência. */
(function () {
  "use strict";
  var FC = window.FC;
  FC.validarExtras = function (s, verificarEstoque, ignorar) {
    var erros = [], v = FC.veiculoById(s.veiculoId), ps = s.protecoes || [], acs = s.acessorios || [];
    if (!Array.isArray(ps) || !Array.isArray(acs)) return ["Proteções e acessórios devem ser listas."];
    var ids = {};
    ps.forEach(function (id) {
      var p = FC.db.protecoes.filter(function (x) { return x.id === id; })[0];
      if (!p || ids[id]) erros.push("Proteção inválida ou repetida.");
      ids[id] = true;
      if (p && (p.inclui || []).some(function (x) { return ps.indexOf(x) >= 0; })) erros.push("O pacote já inclui uma das proteções escolhidas.");
    });
    ids = {};
    acs.forEach(function (a) {
      var ac = a && FC.db.acessorios.filter(function (x) { return x.id === a.id; })[0];
      if (!ac || !Number.isInteger(a.qtd) || a.qtd < 1 || ids[a.id]) { erros.push("Acessório ou quantidade inválida."); return; }
      ids[a.id] = true;
      if (!v || ac.tipos.indexOf(v.tipo) < 0) erros.push("Acessório incompatível com o veículo.");
      var livre = verificarEstoque ? FC.acessorioLivre(ac, s.lojaRetirada, s.inicio, s.fim, ignorar) : (ac.estoque[s.lojaRetirada] || 0);
      if (a.qtd > livre) erros.push("Sem estoque de " + ac.nome + " para a quantidade escolhida.");
    });
    return erros;
  };
  FC.parcelasPermitidas = function (valor) {
    var c = FC.cfg().parcelamento, max = c.habilitado ? c.maxParcelas : 1, out = [1];
    for (var n = 2; n <= max; n++) if (valor / n >= c.minParcela) out.push(n);
    return out;
  };
})();
