-- Expansão compatível: preserva reservas e pagamentos existentes.
ALTER TABLE clientes ADD COLUMN preferencias_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE reservas ADD COLUMN dados_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE reservas ADD COLUMN revisao INTEGER NOT NULL DEFAULT 0;
ALTER TABLE reservas ADD COLUMN verificado_em TEXT;
CREATE TABLE comandos_reserva (id TEXT PRIMARY KEY, codigo TEXT NOT NULL, revisao INTEGER NOT NULL);
CREATE TRIGGER comando_sem_concorrencia BEFORE INSERT ON comandos_reserva
WHEN NEW.revisao <> (SELECT revisao FROM reservas WHERE codigo=NEW.codigo)
BEGIN SELECT RAISE(ABORT,'REVISAO_DESATUALIZADA'); END;
CREATE TABLE recuperacoes (
  id TEXT PRIMARY KEY, cliente_id TEXT NOT NULL REFERENCES clientes(id),
  codigo_hash TEXT NOT NULL, expira_em TEXT NOT NULL, tentativas INTEGER NOT NULL DEFAULT 0, usado INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE consumos_recuperacao(id TEXT PRIMARY KEY REFERENCES recuperacoes(id));
CREATE TRIGGER recuperacao_uso_unico BEFORE INSERT ON consumos_recuperacao
WHEN (SELECT usado FROM recuperacoes WHERE id=NEW.id)<>0
BEGIN SELECT RAISE(ABORT,'UNIQUE recuperacao usada'); END;
CREATE TABLE reembolsos (
  id TEXT PRIMARY KEY, reserva_codigo TEXT NOT NULL REFERENCES reservas(codigo),
  valor REAL NOT NULL CHECK(valor > 0), motivo TEXT NOT NULL, criado_em TEXT NOT NULL
);
CREATE TABLE estoque_acessorios (
  acessorio_id TEXT NOT NULL, loja_id TEXT NOT NULL, quantidade INTEGER NOT NULL CHECK(quantidade >= 0),
  PRIMARY KEY(acessorio_id, loja_id)
);
CREATE TABLE ocupacao_acessorios (
  reserva_codigo TEXT NOT NULL REFERENCES reservas(codigo), acessorio_id TEXT NOT NULL, loja_id TEXT NOT NULL,
  inicio TEXT NOT NULL, fim TEXT NOT NULL, quantidade INTEGER NOT NULL CHECK(quantidade > 0), expira_em TEXT,
  PRIMARY KEY(reserva_codigo, acessorio_id)
);
CREATE INDEX ocupacao_acessorios_intervalo ON ocupacao_acessorios(acessorio_id, loja_id, inicio, fim);
CREATE TABLE sessoes_empresa (
  token_hash TEXT PRIMARY KEY, usuario_id TEXT NOT NULL, expira_em TEXT NOT NULL
);
-- Uma reserva e seus recursos são gravados no mesmo batch. Falha de capacidade reverte o batch inteiro.
CREATE TRIGGER ocupacao_sem_sobreposicao BEFORE INSERT ON ocupacao
WHEN EXISTS(SELECT 1 FROM ocupacao o WHERE o.recurso=NEW.recurso AND o.ref<>NEW.ref
  AND o.inicio<NEW.fim AND o.fim>NEW.inicio
  AND (o.expira_em IS NULL OR o.expira_em>COALESCE((SELECT COALESCE(verificado_em,criado_em) FROM reservas WHERE codigo=NEW.ref),strftime('%Y-%m-%dT%H:%M:%fZ','now'))))
BEGIN SELECT RAISE(ABORT,'CAPACIDADE_VEICULO'); END;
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
