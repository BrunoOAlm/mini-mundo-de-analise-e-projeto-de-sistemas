/* Contratos das telas com a API. Mantém o painel e os cadastros locais do protótipo. */
(function () {
  "use strict";
  var FC=window.FC,$=FC.$,$$=FC.$$,esc=FC.esc,brl=FC.brl;
  var cache=null,pendente=null,originalSessao=FC.sessaoCliente,adminCarregado=null;
  FC.carregarAdmin=function(){
    if(adminCarregado)return adminCarregado;
    var prefix=FC.PAGINA==="inicio"?"../claude/":"";
    adminCarregado=["admin.js","painel-dados.js","painel.js","admin-cadastros.js"].reduce(function(p,n){return p.then(function(){return new Promise(function(ok,erro){var el=document.createElement("script");el.src=prefix+"js/"+n;el.onload=ok;el.onerror=erro;document.body.appendChild(el);});});},Promise.resolve()).then(function(){return FC.adminAtual()?FC.carregarEmpresa():null;});
    return adminCarregado;
  };
  FC.carregarReservas=function(forcar){
    var c=FC.clienteAtual();if(!c||!c.servidor)return Promise.resolve({ok:true,dados:{reservas:[]}});
    if(!forcar&&cache&&cache.cliente===c.id&&Date.now()-cache.em<15000)return Promise.resolve(cache.resposta);
    if(pendente)return pendente;
    pendente=FC.api("GET","/reservas").then(function(x){
      if(x.ok){var ids={};x.dados.reservas.forEach(function(r){ids[r.codigo]=true;FC.guardarReservaServidor(r);});
        FC.db.reservas=FC.db.reservas.filter(function(r){return r.clienteId!==c.id||ids[r.codigo];});
        cache={cliente:c.id,em:Date.now(),resposta:x};FC.save();}
      return x;
    }).finally(function(){pendente=null;});return pendente;
  };
  FC.carregarMensagens=function(){var c=FC.clienteAtual();if(!c||!c.servidor)return Promise.resolve();return FC.api("GET","/mensagens").then(function(x){if(x.ok){FC.db.saida=FC.db.saida.filter(function(m){return !(m.servidor&&m.clienteId===c.id);}).concat(x.dados.mensagens);FC.save();}return x;});};
  FC.carregarPrivacidade=function(){var c=FC.clienteAtual();if(!c||!c.servidor)return Promise.resolve();return FC.api("GET","/privacidade").then(function(x){if(x.ok){FC.db.lgpd=FC.db.lgpd.filter(function(p){return !(p.servidor&&p.clienteId===c.id);}).concat(x.dados.pedidos);FC.save();}return x;});};
  function carregarConta(){return Promise.all([FC.carregarReservas(true),FC.carregarMensagens(),FC.carregarPrivacidade()]);}
  FC.sessaoCliente=function(){return originalSessao().then(function(c){return c?carregarConta().then(function(){return c;}):null;});};
  var entrar=FC.entrarCliente;
  FC.entrarCliente=function(i,s){return entrar(i,s).then(function(r){return r.erro?r:carregarConta().then(function(x){return x[0].ok?r:{erro:x[0].dados.erro};});});};
  FC.comandoReserva=function(r,acao,p){
    return FC.api("POST","/reservas/"+encodeURIComponent(r.codigo)+"/"+acao,Object.assign({revisao:r.revisao},p||{})).then(function(x){
      if(x.ok&&x.dados.reserva){cache=null;FC._ocupChave=null;FC.guardarReservaServidor(x.dados.reserva);}
      return x;
    });
  };
  function resultado(x,msg){if(!x.ok){FC.toast(x.dados.erro||"Não foi possível salvar. Tente novamente.","bad");return false;}FC.toast(msg,"ok");FC.closeModal();FC.render();return true;}
  function perfil(form,dados){var bt=$("button[type=submit]",form);bt.disabled=true;return FC.api("POST","/perfil",dados).then(function(x){
    if(x.ok){FC.guardarClienteServidor(x.dados.cliente);FC.toast("Dados salvos no servidor.","ok");FC.render();}
    else {var mapa={nome:"dd-nome",email:"dd-email",telefone:"dd-tel"};Object.keys(x.dados.campos||{}).forEach(function(k){var el=$("#"+mapa[k],form);if(el)FC.erroCampo(el,x.dados.campos[k]);});FC.toast(x.dados.erro||"Não foi possível salvar.","bad");}
  }).finally(function(){bt.disabled=false;});}

  // Captura apenas formulários identificados, antes dos handlers locais legados.
  document.addEventListener("submit",function(e){
    var f=e.target,c=FC.clienteAtual();
    if(f.id==="dd-form"&&c&&c.servidor){e.preventDefault();e.stopImmediatePropagation();perfil(f,{nome:$("#dd-nome",f).value,email:$("#dd-email",f).value,telefone:$("#dd-tel",f).value,marketing:$("#dd-mkt",f).checked,newsletter:$("#dd-news",f).checked});}
    if(f.id==="sg-form"&&c&&c.servidor){e.preventDefault();e.stopImmediatePropagation();
      if($("#sg-n",f).value!==$("#sg-c",f).value){FC.erroCampo($("#sg-c",f),"As senhas não conferem.");return;}
      FC.api("POST","/senha",{atual:$("#sg-a",f).value,nova:$("#sg-n",f).value}).then(function(x){if(x.ok){f.reset();FC.toast("Senha alterada; outras sessões encerradas.","ok");}else FC.erroCampo($("#sg-a",f),x.dados.erro);});}
    if(f.id==="rc-form"){e.preventDefault();e.stopImmediatePropagation();var email=$("#rc-email",f).value;
      FC.api("POST","/recuperar",{email:email}).then(function(x){if(!x.ok){FC.toast(x.dados.erro,"bad");return;}var rec=x.dados.recuperacao,b=$("#rc-step2");
        b.innerHTML='<p role="status">'+esc(rec.msg)+'</p>'+(rec.mensagemSimulada?'<details><summary>Caixa de saída simulada</summary><p>'+esc(rec.mensagemSimulada)+'</p></details>':'')+'<form id="rec-servidor" class="stack">'+FC.fld("Código recebido",'<input class="inp" name="codigo" inputmode="numeric" maxlength="6" required>')+FC.fld("Nova senha",'<input class="inp" name="nova" type="password" autocomplete="new-password" required>')+'<button class="btn btn--primary" type="submit">Redefinir senha</button></form>';
        $("#rec-servidor",b).addEventListener("submit",function(ev){ev.preventDefault();FC.api("POST","/redefinir",{id:rec.id,codigo:this.elements.codigo.value,nova:this.elements.nova.value}).then(function(y){if(y.ok){b.innerHTML='<p role="status">Senha redefinida. Entre com a nova senha.</p>';}else FC.toast(y.dados.erro,"bad");});});});}
    if(f.id==="doc-form"&&c&&c.servidor){e.preventDefault();e.stopImmediatePropagation();var arq=$("#dc-arq",f).files[0],val=$("#dc-val",f).value;
      if(!arq||!val||arq.size>5*1024*1024||!/^.+\.(pdf|jpe?g|png)$/i.test(arq.name)){FC.toast("Informe validade e um PDF/JPG/PNG de até 5 MB.","bad");return;}
      perfil(f,{cnh:{categoria:$("#dc-cat",f).value,validade:val,restricoes:$$(".dc-res:checked",f).map(function(x){return x.value;}),arquivo:{nome:arq.name,tipo:arq.type,tamanho:arq.size}}});}
    if(f.id==="lg2-form"&&c&&c.servidor){e.preventDefault();e.stopImmediatePropagation();var bt=$("button[type=submit]",f);bt.disabled=true;
      FC.api("POST","/privacidade",{tipo:$("#lp-tipo",f).value,detalhes:$("#lp-det",f).value,senha:$("#lp-pw",f).value}).then(function(x){
        if(!x.ok){FC.erroCampo($("#lp-pw",f),x.dados.erro);return;}
        if(x.dados.pedido.tipo.indexOf("marketing")>=0){c.marketing=false;c.newsletter=false;}
        return FC.carregarPrivacidade().then(function(){FC.toast("Pedido "+x.dados.pedido.protocolo+" registrado.","ok");FC.render();});
      }).finally(function(){bt.disabled=false;});}
    if($("#la-email",f)){e.preventDefault();e.stopImmediatePropagation();var ident=$("#la-email",f).value,senha=$("#la-senha",f).value,bt=$("button[type=submit]",f);bt.disabled=true;
      FC.api("POST","/empresa/login",{ident:ident,senha:senha}).then(function(x){bt.disabled=false;if(!x.ok){var er=$("#la-erro",f);er.hidden=false;er.textContent=x.dados.erro;return;}
        var local=FC.loginAdmin(ident,senha);if(local.erro){FC.toast(local.erro,"bad");return;}return FC.carregarEmpresa().then(function(y){if(y.ok)FC.go("#/admin/painel");else FC.render();});});}
  },true);

  var antigoDetalhe=FC.detalheReservaCliente;
  FC.detalheReservaCliente=function(r){
    antigoDetalhe(r);
    if(!r.servidor)return;
    var b=$("#modal-body"),can=$("#dr-can",b);
    if(can){var novo=can.cloneNode(true);can.replaceWith(novo);novo.addEventListener("click",function(){
      var cfg=r.configSnapshot&&r.configSnapshot.cancelamento||FC.cfg().cancelamento;
      var pago=(r.pagamentos||[]).filter(function(x){return /^aprovado/.test(x.resultado);}).reduce(function(n,x){return n+x.valor;},0)-(r.reembolsos||[]).reduce(function(n,x){return n+x.valor;},0);
      var multa=(new Date(r.inicio)-Date.now())/36e5>=cfg.semMultaAteHoras?0:Math.round(pago*cfg.multaPct)/100,reembolso=Math.round((pago-multa)*100)/100;
      FC.confirmar2("Cancelar reserva "+r.codigo,'<p>Política de demonstração: multa '+brl(multa)+'. Reembolso '+brl(reembolso)+'.</p>',"Confirmar cancelamento",function(){FC.comandoReserva(r,"cancelar",{aceite:true,reembolso:reembolso}).then(function(x){resultado(x,"Reserva cancelada; reembolso simulado registrado.");});},true);
    });}
    var av=$("#dr-av",b);if(av){var na=av.cloneNode(true);av.replaceWith(na);na.addEventListener("click",function(){var m=FC.modal("Avaliar locação",FC.fld("Nota",'<select class="sel" id="nota-servidor"><option>5</option><option>4</option><option>3</option><option>2</option><option>1</option></select>')+FC.fld("Comentário",'<textarea class="txt" id="comentario-servidor" maxlength="500"></textarea>')+'<button type="button" class="btn btn--primary" id="avaliar-servidor">Enviar avaliação</button>');$("#avaliar-servidor",m).addEventListener("click",function(){FC.comandoReserva(r,"avaliar",{nota:+$("#nota-servidor",m).value,comentario:$("#comentario-servidor",m).value}).then(function(x){resultado(x,"Avaliação registrada.");});});});}
  };
  function editar(r,prorrogar){
    var antigo=prorrogar?antigaProrrogacao:antigaAlteracao;if(!r.servidor){antigo(r);return;}
    var m=FC.modal((prorrogar?"Prorrogar ":"Alterar reserva ")+r.codigo,'<p>O preço é calculado pelo servidor. Nenhuma mudança vale antes do aceite e da aprovação da diferença no simulador.</p><div class="form-grid">'+
      FC.fld("Nova data de devolução",'<input class="inp" id="pv-data" type="date" value="'+FC.isoDate(prorrogar?new Date(new Date(r.fim).getTime()+864e5):r.fim)+'">')+FC.fld("Hora",'<input class="inp" id="pv-hora" type="time" step="1800" value="'+FC.horaBR(r.fim)+'">')+
      '<fieldset class="fld span-all"><legend>Proteções opcionais</legend>'+FC.db.protecoes.map(function(p){return '<label class="chk"><input type="checkbox" class="pv-prot" value="'+p.id+'"'+(r.protecoes.indexOf(p.id)>=0?' checked':'')+'> '+esc(p.nome)+'</label>';}).join('')+'</fieldset>'+FC.db.acessorios.filter(function(a){return a.tipos.indexOf(r.tipo)>=0;}).map(function(a){var atual=r.acessorios.filter(function(x){return x.id===a.id;})[0];return FC.fld(a.nome,'<input class="inp pv-ac" data-id="'+a.id+'" type="number" min="0" max="'+(a.estoque[r.lojaRetirada]||0)+'" value="'+(atual?atual.qtd:0)+'">');}).join('')+'</div><div id="pv-preco" aria-live="polite"></div>'+FC.fld("Meio de pagamento da diferença",'<select class="sel" id="pv-metodo"><option value="pix">Pix</option><option value="credito">Crédito</option><option value="debito">Débito</option></select>')+FC.fld("Resultado do pagamento simulado",'<select class="sel" id="pv-resultado"><option value="aprovado">Aprovar</option><option value="recusado">Recusar</option><option value="pendente">Pendente</option></select>')+'<label class="chk"><input type="checkbox" id="pv-aceite"> Aceito o novo período e o preço apresentado.</label><div class="row"><button class="btn btn--ghost" id="pv-cotar" type="button">Calcular diferença</button><button class="btn btn--primary" id="pv-salvar" type="button" disabled>Aceitar e pagar diferença</button></div>',{wide:true});
    var cotacao=null;
    function dados(){return {acao:prorrogar?"prorrogar":"alterar",fim:FC.combina($("#pv-data",m).value,$("#pv-hora",m).value).toISOString(),protecoes:$$(".pv-prot:checked",m).map(function(x){return x.value;}),acessorios:$$(".pv-ac",m).filter(function(x){return +x.value>0;}).map(function(x){return {id:x.dataset.id,qtd:+x.value};})};}
    m.addEventListener("change",function(e){if(e.target.matches("#pv-data,#pv-hora,.pv-prot,.pv-ac")){cotacao=null;$("#pv-salvar",m).disabled=true;$("#pv-preco",m).textContent="As escolhas mudaram. Calcule novamente.";}});
    $("#pv-cotar",m).addEventListener("click",function(){var p;try{p=dados();}catch(e){FC.toast("Informe data e hora válidas.","bad");return;}FC.api("POST","/reservas/"+r.codigo+"/cotar",p).then(function(x){if(!x.ok){$("#pv-preco",m).textContent=x.dados.erro;return;}cotacao=x.dados.cotacao;$("#pv-preco",m).innerHTML=FC.priceBox(cotacao.preco)+'<p>Diferença: <strong>'+brl(cotacao.diferenca)+'</strong></p>'+(cotacao.agendar?'<p>As novas semanas serão cobradas antes de começar. Nada adicional é cobrado agora.</p>':'');$("#pv-salvar",m).textContent=cotacao.agendar?"Aceitar novas cobranças semanais":"Aceitar e pagar diferença";$("#pv-salvar",m).disabled=false;});});
    $("#pv-salvar",m).addEventListener("click",function(){if(!cotacao||!$("#pv-aceite",m).checked){FC.toast("Calcule e aceite o novo preço.","bad");return;}this.disabled=true;var bt=this;FC.comandoReserva(r,prorrogar?"prorrogar":"alterar",Object.assign(dados(),{total:cotacao.preco.total,aceite:true,metodo:$("#pv-metodo",m).value,resultado:$("#pv-resultado",m).value,idEvento:FC.uid("DIF-")})).then(function(x){bt.disabled=false;resultado(x,"Reserva atualizada no servidor.");});});
  }
  var antigaAlteracao=FC.alterarReserva,antigaProrrogacao=FC.prorrogar;
  FC.alterarReserva=function(r){editar(r,false);};FC.prorrogar=function(r){editar(r,true);};

  // Espelha somente reservas do servidor, com sessão própria da equipe e controle de versão.
  var bases={},fila=Promise.resolve(),save=FC.save,aplicando=false;
  var campos=["estado","retirada","devolucao","sinistros","infracoes","despesas","reembolsos","caucaoStatus"];
  function proj(r){var p={revisao:r.revisao};campos.forEach(function(k){if(r[k]!==undefined)p[k]=r[k];});return p;}
  function lembrar(r){bases[r.codigo]={reserva:JSON.parse(JSON.stringify(r)),texto:JSON.stringify(proj(r))};}
  var guardar=FC.guardarReservaServidor;
  FC.guardarReservaServidor=function(r){var antes=aplicando;aplicando=true;var local=guardar(r);if(bases&&bases[r.codigo])lembrar(local);aplicando=antes;return local;};
  FC.carregarEmpresa=function(){return FC.api("GET","/empresa/reservas").then(function(x){if(!x.ok){if(x.status===401){FC.db.sessao.adminId=null;FC.save();}FC.toast(x.dados.erro,"bad");return x;}aplicando=true;
    x.dados.clientes.forEach(function(c){var local=FC.clienteById(c.id);if(local)Object.assign(local,c,{servidor:true});else FC.db.clientes.push(Object.assign({servidor:true},c));});
    x.dados.reservas.forEach(function(r){var local=FC.guardarReservaServidor(r);lembrar(local);});
    FC.db.lgpd=FC.db.lgpd.filter(function(p){return !p.servidor;}).concat(x.dados.pedidos||[]);
    FC.db.saida=FC.db.saida.filter(function(m){return !m.servidor;}).concat(x.dados.mensagens||[]);
    aplicando=false;save();return x;});};
  FC.save=function(){save();if(aplicando||!FC.adminAtual())return;
    FC.db.reservas.filter(function(r){return r.servidor&&bases[r.codigo]&&JSON.stringify(proj(r))!==bases[r.codigo].texto;}).forEach(function(r){var b=bases[r.codigo],p=JSON.parse(JSON.stringify(proj(r)));b.texto=JSON.stringify(p);
      FC.toast("Salvando operação no servidor…");fila=fila.then(function(){p.revisao=b.reserva.revisao;return FC.api("POST","/empresa/reservas/"+r.codigo,p);}).then(function(x){aplicando=true;if(x.ok){Object.assign(r,FC.guardarReservaServidor(x.dados.reserva));lembrar(r);cache=null;FC.toast("Operação sincronizada.","ok");}else{Object.assign(r,b.reserva);lembrar(r);FC.toast(x.dados.erro+" A cópia foi restaurada.","bad");}aplicando=false;save();FC.render();});
    });};
  FC.flushServidor=function(){return fila;};
})();
