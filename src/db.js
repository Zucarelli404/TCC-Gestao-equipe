require('dotenv').config();
const { Pool, types } = require('pg');

// DATE como string 'YYYY-MM-DD' (evita deslocamento de fuso horário)
types.setTypeParser(1082, (v) => v);

// MODO DEMO: PostgreSQL real embutido (PGlite, WebAssembly) em memória.
// Não precisa instalar nada; os dados são recriados a cada inicialização.
const DEMO = ['1', 'true'].includes(String(process.env.DEMO_MODE).toLowerCase());

let pool;
if (DEMO || process.env.PGLITE_DIR) {
  const { PGlite } = require('@electric-sql/pglite');
  const { seed } = require('../scripts/setup-db');
  const pgliteOpts = { parsers: { 1082: (v) => v } };
  const lite = process.env.PGLITE_DIR ? new PGlite(process.env.PGLITE_DIR, pgliteOpts) : new PGlite(pgliteOpts);
  const ready = (async () => {
    try {
      const chk = await lite.query("SELECT to_regclass('public.usuarios') AS tbl;");
      if (!chk.rows[0]?.tbl) {
        await seed(lite, false);
        console.log('Banco inicializado com sucesso.');
      }
    } catch {
      await seed(lite, false);
    }
  })();
  const run = async (text, params) => { await ready; return lite.query(text, params); };
  pool = {
    query: run,
    connect: async () => ({ query: run, release() {} }),
  };
} else {
  pool = new Pool({
    connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/gestao_equipes',
  });
}

const query = (text, params) => pool.query(text, params);

module.exports = { pool, query, DEMO };
