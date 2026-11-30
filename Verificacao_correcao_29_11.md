# Falls Car — verificação das correções locais, 29/11/2026

## Escopo e fontes

Esta versão combina a interface da `main` original (`d1e569826a161a5c01b70dac1e49efbc1f3db9cf`) e o backend original (`f985a9750db94d3c0884c265287505a5015157cf`) na pasta `fallscar_correcao`, branch local `codex/correcoes-auditoria`. Os originais permanecem separados. Não houve push, merge na `main`, deploy nem edição do Google Doc.

As RN01–RN08 foram conferidas antes das mudanças. Fonte: [Documentação Falls Car](https://docs.google.com/document/d/1wHLhhkoZ2NcWfFPoNp6nM3j4UZhHNJzH7pnszfGDqw4/edit?tab=t.8l597tt1xog4), consultada em 29/11/2026, revisão `AHj4eMThf5XKnek_utO3D9_VoopCqheCq9lm3CIogQIZl-CetQZvxoDh5bBdd5HQ8DFY9o0YOj7zRnqqjDlKGDWHfYFVu8ypaoduFBEQviY`; critérios e achados no relatório `../auditoria_completa_originais_29_11/Relatorio_auditoria.md` e matriz de 132 IDs em `../auditoria_completa_originais_29_11/Matriz_requisitos.csv`. Esta verificação reexamina os achados A01–A20 e os fluxos afetados. Não equivale a executar os 132 requisitos individualmente em navegadores e dispositivos físicos.

Cadu confirmou em 29/11/2026 que o **motorista contratado permanece** no projeto, conforme RF04/RF73/RF77 do documento online. O plano para **motorista de aplicativo** (RF95) é outro produto e foi mantido. Limite de condutores segue pendente. Multa de cancelamento, caução, proteção e diária do motorista continuam **políticas de demonstração**, pois faltam condições finais aprovadas. CNH oficial não é necessária no escopo da disciplina de UX; a categoria é declarada e validada apenas pelas regras simuladas do protótipo.

## Resultado por achado

`Atendido` aqui significa que a falha específica do relatório original foi corrigida e teve evidência indicada. `Parcial` indica que a parte comprovada foi corrigida, mas resta limite funcional ou de verificação.

| Achado | IDs principais | Resultado | Evidência / limite |
|---|---|---|---|
| A01 — fontes concorrentes de reservas | RF53, RNF25 | Atendido no fluxo testado | Cliente e ADM leem a mesma reserva D1 `FC-FY3R6V`; conta, detalhe e refresh concordam. |
| A02 — perfil e sessão divergentes | RF20, RF52 | Atendido no contrato testado | Perfil e troca de senha persistem no servidor; teste automatizado de sessão antiga revogada. |
| A03 — pós-venda separado | RF24, RF29, RF82, RF89 | Parcial | Alteração, cancelamento, check-in, avaliação, contestação e pedido de privacidade passam por API; ADM ainda contém cadastros de demonstração locais. |
| A04 — DTO incompleto | RF49, RF53, RF66, RNF22 | Atendido no fluxo testado | Seleção, aceite, extras, versões, pagamentos e eventos retornam no objeto; Financeiro mostrou R$ 1.180 pago para duas semanas, igual à conta. |
| A05 — estoque de acessórios | RF19, RF42, RN02, RN03 | Atendido nos casos testados | Quantidade 999 recusada; disputa concorrente pelo último item gera uma vencedora; intervalos separados não são somados indevidamente. |
| A06 — proteção duplicada | RF41, RNF13 | Atendido | API rejeita pacote junto com proteção nele incluída. |
| A07 — parcelamento | RF46, RNF14 | Atendido | Servidor respeita máximo configurado e parcela mínima; teste com 12 parcelas rejeitado. |
| A08 — bloqueio órfão | RN03, RNF01, RNF21 | Atendido no caso induzido | Reserva e ocupação entram em batch atômico; falha controlada deixa zero ocupações órfãs. |
| A09 — horário | RF14, RF36, RN01 | Atendido | Domingo oferece 48 horários de meia em meia hora; expediente é informado sem bloquear o intervalo permitido no documento. |
| A10 — vídeo e áudio | RNF08 | Atendido no navegador testado | Controle visível de som no vídeo, preferência mantida; vídeo inicia sem áudio. Teste em aparelho físico pendente. |
| A11 — regressão de estados | RF79, RF80, RNF21 | Atendido nos casos testados | Aprovação não regride para recusa; cancelamento não ressuscita por evento atrasado; duplicidade de pagamento não cobra de novo. |
| A12 — plano semanal | RF95 | Atendido como simulação | API exige duração e EAR, salva calendário, cobra semana uma vez e agenda semanas de prorrogação. No navegador, terceira semana foi paga e permaneceu paga após refresh. Não há cobrança automática real. |
| A13 — cache de disponibilidade | RNF11, RNF14 | Atendido | Falha não é cacheada como resposta válida; próxima consulta tenta novamente. |
| A14 — IDs e semântica | RNF08 | Parcial | IDs duplicados, nome do chat e hierarquia da confirmação corrigidos; não houve auditoria completa com leitor de tela e teclado em todas as rotas. |
| A15 — largura estreita | RNF07 | Parcial | Conta e detalhe ADM sem overflow horizontal em 320 CSS px; menu ADM abre/fecha e deixa o conteúdo acessível logo após cabeçalho. Revisão completa em 390/768/1280 e aparelho físico pendente. |
| A16 — RNE/CRNM | RF20, RNF14 | Atendido | Tipo preservado no formulário e aceito pela API; teste de leitura do perfil. |
| A17 — Range de vídeo | RNF07, RNF08 | Atendido no caminho testado | Pedido de 1 KiB não materializa os 8 MiB; sufixo e 416 preservados. |
| A18 — carga e gravação | RNF16, RNF17 | Parcial | ADM carregado sob demanda, pacote de distribuição minificado, consultas de reservas administrativas em lote; `FC.save` local ainda serializa a base e não há medição de RAM/LCP/INP de produção. |
| A19 — motorista contratado | RF04, RF73, RF77, RN02, RN03, RN06 | Atendido no fluxo testado | Oferta restaurada, tarifa discriminada, habilitação e agenda conferidas, reserva com motorista paga e persistida no D1. Valor de R$ 280/dia ainda é referência PM01. |
| A20 — acabamento | RNF08 | Atendido no ponto observado | Favicon presente e comprovante identificado como simulação; não houve nova auditoria visual integral. |

## Verificações executadas

- `npm test`: **103 testes passaram, zero falhas** na rechecagem final. Inclui regras de reserva, pagamento, disputa de recursos, sessão, perfis, pós-venda, plano semanal, mensagens simuladas, privacidade, restauração da base e rascunho do visitante.
- `npm run pacote`: concluído, **142 arquivos** na distribuição local `.dist`.
- `node --check`: **41 arquivos** JS/MJS/CJS válidos.
- `git diff --check`: sem erro de whitespace; avisos de conversão LF/CRLF não afetam a execução.
- Worker + D1 local isolado: criação e confirmação de `FC-FY3R6V`, duas semanas pagas inicialmente, três mensagens, mesma reserva no ADM, pedido `LGPD-0VCB7LV7SO` respondido e logout administrativo revogado. Registro: `../validacao_correcao_29_11/evidencias/fluxo-http-novo.json`.
- Navegador local: reserva, preço, CNH simulada e eventos vistos no ADM; cliente pagou a terceira semana no simulador e o estado persistiu após refresh; pedido e resposta de privacidade vistos na conta; menu ADM verificado em 320 CSS px. O JSON HTTP foi capturado **antes** desse pagamento da terceira semana e por isso registra a terceira como pendente naquele instante.

## Limites para apresentação

1. Comunicações são armazenadas e mostradas como **caixa simulada**. Não há disparo externo de e-mail/WhatsApp nem agendador em segundo plano. O status de lembrete vencido é calculado quando a caixa é lida.
2. Pix, débito, crédito, comprovantes e reembolsos são simulações. Não há gateway, captura real, estorno bancário ou validação oficial da CNH.
3. Operações administrativas locais de frota, tarifas e cadastros continuam no navegador conforme RNF19/RNF25. As reservas do servidor e os pedidos de privacidade são compartilhados. Antes de mostrar um fluxo específico em aula, é necessário ensaiar esse fluxo na versão final integrada.
4. A política de cobrança semanal após vencimento exige contato com a loja; o protótipo não executa cobrança automática. As políticas comerciais finais devem vir do professor antes de uso real.
5. `npm run dev` agora preserva o D1 local entre reinícios. `npm run base:local` é a restauração explícita e apaga os dados de demonstração existentes naquele D1 local. Consulte o `README.md` antes de rodar.

As mudanças permanecem locais e não foram incorporadas à `main` do GitHub. A revisão aqui é evidência para selecionar o que será levado à branch compartilhada e depois à `main`.

## Rechecagem no navegador e no D1 local, 29/11/2026

O endereço `127.0.0.1:8788` servia outro checkout (`fallscar_local`), sem `integracao.js` e sem os controles atuais do vídeo. A inspeção inicial nessa porta não é evidência da branch `fallscar_correcao`. O pacote atual foi reconstruído e testado em `http://127.0.0.1:8790/`.

| Requisito / regra | Evidência observada em 8790 | Resultado |
|---|---|---|
| RF04, RF73, RF77, RN02, RN03, RN06 | A etapa de condutores oferece Marcos Lima; R$ 280 por diária compõe R$ 1.479 com pacote de proteção e cadeirinha. API cria reserva e bloqueia `V:V009` e `M:D1`; teste de disputa com outro veículo retorna 409. | Atendido no fluxo testado; preço é PM01. |
| RF05, RF25, RF45, RF53, RF68, RF85, RNF21, RNF25 | `FC-Z7VVKT` foi pago por Pix simulado, confirmou, permaneceu na conta após refresh e consta no D1 com `estado=confirmada`, `pagamento=aprovado`, `motorista_id=D1`. Três mensagens simuladas aparecem na conta após migrações 0003 e 0004. | Atendido no fluxo testado. |
| RF24, RF29 | O detalhe da reserva `FC-Z7VVKT` abre o formulário de alteração com preço calculado no servidor e aceite explícito. Nenhuma alteração foi enviada nesse teste; os testes automatizados de alteração e prorrogação passaram. | Parcial no navegador. |
| RNF07, RNF08 | Página inicial atual mostra controles de som e pausa; o vídeo inicia mudo, ativa o áudio ao clique e volta a silenciar. O menu móvel inclui `Entrar`/`Minha conta`; em 320 CSS px não houve rolagem horizontal. | Atendido nos pontos observados; aparelho físico e leitor de tela não testados. |
| RF91 | Rascunho de visitante deixa de ser apagado ao receber 401 de `/api/eu` sem sessão anterior; teste confirma preservação e limpeza no logout real. | Atendido no teste automatizado; refresh de visitante não foi repetido no navegador. |

**Causas corrigidas:** a semente do Worker era criada antes da primeira requisição, quando o relógio do ambiente podia estar em 1970; isso deixava a CNH do motorista com validade em 1972 e a API o recusava. Agora o catálogo é iniciado na primeira requisição. O D1 local tinha apenas migrações 0001/0002; a 0003 criou a caixa de mensagens e a 0004 recompôs as mensagens das reservas já pagas. `npm run dev` passou a aplicar migrações pendentes sem restaurar os dados.

**Limite desta rechecagem:** 103 testes automatizados passaram. Navegador cobriu a jornada de locação com motorista, extras, Pix simulado, refresh, conta, mensagens e abertura do pós-venda. O login do ADM e cada uma das 132 entradas da matriz não foram reexecutados manualmente nesta passagem; testes anteriores e de API cobrem parte deles. Nada foi enviado ao repositório remoto nem ao documento online.
