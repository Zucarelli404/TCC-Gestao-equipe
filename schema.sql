-- Gestão de Equipes — esquema PostgreSQL
-- Autorização: usuarios -> perfis -> perfil_permissoes -> permissoes
-- O cargo (cargos) é apenas informação organizacional.

CREATE TABLE IF NOT EXISTS cargos (
  id         SERIAL PRIMARY KEY,
  nome       VARCHAR(60) NOT NULL UNIQUE,
  categoria  VARCHAR(20) NOT NULL CHECK (categoria IN ('gestor','lider','operador')),
  ordem      INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS perfis (
  id         SERIAL PRIMARY KEY,
  nome       VARCHAR(60) NOT NULL UNIQUE,
  descricao  TEXT,
  sistema    BOOLEAN NOT NULL DEFAULT FALSE  -- perfil protegido (não excluível / permissões travadas)
);

CREATE TABLE IF NOT EXISTS permissoes (
  id         SERIAL PRIMARY KEY,
  codigo     VARCHAR(60) NOT NULL UNIQUE,
  descricao  VARCHAR(150) NOT NULL,
  modulo     VARCHAR(40) NOT NULL
);

CREATE TABLE IF NOT EXISTS perfil_permissoes (
  perfil_id     INT NOT NULL REFERENCES perfis(id) ON DELETE CASCADE,
  permissao_id  INT NOT NULL REFERENCES permissoes(id) ON DELETE CASCADE,
  PRIMARY KEY (perfil_id, permissao_id)
);

CREATE TABLE IF NOT EXISTS usuarios (
  id             SERIAL PRIMARY KEY,
  nome           VARCHAR(120) NOT NULL,
  email          VARCHAR(160) NOT NULL UNIQUE,
  senha_hash     TEXT NOT NULL,
  cargo_id       INT NOT NULL REFERENCES cargos(id) ON DELETE RESTRICT,
  perfil_id      INT NOT NULL REFERENCES perfis(id) ON DELETE RESTRICT,
  ativo          BOOLEAN NOT NULL DEFAULT TRUE,
  data_cadastro  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_usuarios_cargo  ON usuarios(cargo_id);
CREATE INDEX IF NOT EXISTS idx_usuarios_perfil ON usuarios(perfil_id);

CREATE TABLE IF NOT EXISTS wikis (
  id         SERIAL PRIMARY KEY,
  nome       VARCHAR(120) NOT NULL UNIQUE,
  descricao  TEXT
);

CREATE TABLE IF NOT EXISTS wiki_artigos (
  id             SERIAL PRIMARY KEY,
  wiki_id        INT NOT NULL REFERENCES wikis(id) ON DELETE CASCADE,
  titulo         VARCHAR(200) NOT NULL,
  conteudo       TEXT NOT NULL,
  autor_id       INT NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
  status         VARCHAR(20) NOT NULL DEFAULT 'publicado' CHECK (status IN ('rascunho','publicado')),
  criado_em      TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS onevones (
  id                SERIAL PRIMARY KEY,
  lider_id          INT NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
  operador_id       INT NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
  data              DATE NOT NULL,
  assunto           VARCHAR(200) NOT NULL,
  pontos_positivos  TEXT,
  pontos_melhorar   TEXT,
  observacoes       TEXT,
  status            VARCHAR(20) NOT NULL DEFAULT 'Agendado' CHECK (status IN ('Agendado','Realizado','Cancelado')),
  criado_em         TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (lider_id <> operador_id)
);
CREATE INDEX IF NOT EXISTS idx_onevones_operador ON onevones(operador_id, data DESC);
CREATE INDEX IF NOT EXISTS idx_onevones_lider    ON onevones(lider_id);

CREATE TABLE IF NOT EXISTS criterios_avaliacao (
  id     SERIAL PRIMARY KEY,
  nome   VARCHAR(80) NOT NULL UNIQUE,
  ordem  INT NOT NULL DEFAULT 0,
  ativo  BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS avaliacoes (
  id            SERIAL PRIMARY KEY,
  avaliado_id   INT NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
  avaliador_id  INT NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
  data          DATE NOT NULL DEFAULT CURRENT_DATE,
  media         NUMERIC(3,2) NOT NULL,
  comentario    TEXT,
  criado_em     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (avaliado_id <> avaliador_id)
);
CREATE INDEX IF NOT EXISTS idx_avaliacoes_avaliado ON avaliacoes(avaliado_id, data);

CREATE TABLE IF NOT EXISTS avaliacao_notas (
  avaliacao_id  INT NOT NULL REFERENCES avaliacoes(id) ON DELETE CASCADE,
  criterio_id   INT NOT NULL REFERENCES criterios_avaliacao(id) ON DELETE RESTRICT,
  -- 1.0 a 5.0 em passos de 0.5
  nota          NUMERIC(2,1) NOT NULL CHECK (nota BETWEEN 1 AND 5 AND (nota * 2) = trunc(nota * 2)),
  PRIMARY KEY (avaliacao_id, criterio_id)
);
