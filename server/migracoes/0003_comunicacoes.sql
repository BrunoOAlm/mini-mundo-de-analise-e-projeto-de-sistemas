-- Mensagens e pedidos da conta continuam visíveis após recarregar a página.
CREATE TABLE IF NOT EXISTS mensagens (
  id TEXT PRIMARY KEY,
  cliente_id TEXT NOT NULL REFERENCES clientes(id),
  reserva_codigo TEXT REFERENCES reservas(codigo),
  para TEXT NOT NULL,
  canal TEXT NOT NULL,
  evento TEXT NOT NULL,
  assunto TEXT NOT NULL,
  corpo TEXT NOT NULL,
  status TEXT NOT NULL,
  criado_em TEXT NOT NULL,
  agendado_para TEXT
);
CREATE INDEX IF NOT EXISTS mensagens_cliente ON mensagens(cliente_id,criado_em);
CREATE TABLE IF NOT EXISTS pedidos_privacidade (
  protocolo TEXT PRIMARY KEY,
  cliente_id TEXT NOT NULL REFERENCES clientes(id),
  tipo TEXT NOT NULL,
  detalhes TEXT NOT NULL,
  criado_em TEXT NOT NULL,
  status TEXT NOT NULL,
  resposta TEXT
);
CREATE INDEX IF NOT EXISTS pedidos_privacidade_cliente ON pedidos_privacidade(cliente_id,criado_em);
DROP TRIGGER IF EXISTS acessorio_sem_excesso;
CREATE TRIGGER acessorio_sem_excesso BEFORE INSERT ON ocupacao_acessorios
WHEN EXISTS (
 SELECT 1 FROM (
   SELECT NEW.inicio AS instante
   UNION SELECT inicio FROM ocupacao_acessorios
    WHERE acessorio_id=NEW.acessorio_id AND loja_id=NEW.loja_id
      AND inicio>=NEW.inicio AND inicio<NEW.fim
 ) pontos
 WHERE NEW.quantidade + COALESCE((SELECT SUM(o.quantidade) FROM ocupacao_acessorios o
   WHERE o.acessorio_id=NEW.acessorio_id AND o.loja_id=NEW.loja_id AND o.reserva_codigo<>NEW.reserva_codigo
     AND o.inicio<=pontos.instante AND o.fim>pontos.instante
     AND (o.expira_em IS NULL OR o.expira_em>COALESCE((SELECT COALESCE(verificado_em,criado_em) FROM reservas WHERE codigo=NEW.reserva_codigo),strftime('%Y-%m-%dT%H:%M:%fZ','now')))),0)
   > COALESCE((SELECT quantidade FROM estoque_acessorios WHERE acessorio_id=NEW.acessorio_id AND loja_id=NEW.loja_id),0)
)
BEGIN SELECT RAISE(ABORT,'CAPACIDADE_ACESSORIO'); END;
