-- Reservas pagas antes da criação da caixa de mensagens recebem o histórico simulado.
-- IDs estáveis e INSERT OR IGNORE mantêm a migração idempotente.
INSERT OR IGNORE INTO mensagens (id, cliente_id, reserva_codigo, para, canal, evento, assunto, corpo, status, criado_em, agendado_para)
SELECT 'MSG-' || r.codigo || '-CONF', r.cliente_id, r.codigo, c.email, 'e-mail', 'confirmacao',
       'Reserva ' || r.codigo || ' confirmada', 'Pagamento aprovado no simulador. Confira os detalhes na conta.',
       'entregue (simulado)', COALESCE(r.verificado_em, r.criado_em), NULL
FROM reservas r JOIN clientes c ON c.id = r.cliente_id
WHERE EXISTS (SELECT 1 FROM pagamentos p WHERE p.reserva_codigo = r.codigo AND p.resultado LIKE 'aprovado%');

INSERT OR IGNORE INTO mensagens (id, cliente_id, reserva_codigo, para, canal, evento, assunto, corpo, status, criado_em, agendado_para)
SELECT 'MSG-' || r.codigo || '-RET', r.cliente_id, r.codigo, c.email, 'e-mail', 'lembrete_retirada',
       'Retirada de ' || r.codigo, 'Confira loja e horário antes da retirada.',
       'agendada', COALESCE(r.verificado_em, r.criado_em),
       MAX(COALESCE(r.verificado_em, r.criado_em), strftime('%Y-%m-%dT%H:%M:%fZ', r.inicio, '-1 day'))
FROM reservas r JOIN clientes c ON c.id = r.cliente_id
WHERE EXISTS (SELECT 1 FROM pagamentos p WHERE p.reserva_codigo = r.codigo AND p.resultado LIKE 'aprovado%');

INSERT OR IGNORE INTO mensagens (id, cliente_id, reserva_codigo, para, canal, evento, assunto, corpo, status, criado_em, agendado_para)
SELECT 'MSG-' || r.codigo || '-DEV', r.cliente_id, r.codigo, c.email, 'e-mail', 'lembrete_devolucao',
       'Devolução de ' || r.codigo, 'Confira loja e horário antes da devolução.',
       'agendada', COALESCE(r.verificado_em, r.criado_em),
       MAX(COALESCE(r.verificado_em, r.criado_em), strftime('%Y-%m-%dT%H:%M:%fZ', r.fim, '-1 day'))
FROM reservas r JOIN clientes c ON c.id = r.cliente_id
WHERE EXISTS (SELECT 1 FROM pagamentos p WHERE p.reserva_codigo = r.codigo AND p.resultado LIKE 'aprovado%');
