// Cria o banco (se necessário), aplica schema.sql e popula dados iniciais.
// Uso: npm run db:setup            (dados base + demonstração)
//      npm run db:setup -- --base  (somente dados base + administrador)
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const bcrypt = require('bcryptjs');

const url = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/gestao_equipes';
const soBase = process.argv.includes('--base');

const CARGOS = [['Gestor', 'gestor', 1], ['Líder', 'lider', 2], ['Operador 1', 'operador', 3], ['Operador 2', 'operador', 4], ['Operador 3', 'operador', 5], ['Operador 4', 'operador', 6]];

const PERMISSOES = [
  ['usuarios.gerenciar', 'Gerenciar usuários', 'Usuários'],
  ['cargos.gerenciar', 'Gerenciar cargos', 'Usuários'],
  ['perfis.gerenciar', 'Gerenciar perfis', 'Acesso'],
  ['permissoes.gerenciar', 'Gerenciar permissões', 'Acesso'],
  ['equipe.visualizar', 'Visualizar equipe', 'Equipe'],
  ['wiki.acessar', 'Acessar Wiki', 'Wiki'],
  ['wiki.criar', 'Criar artigos da Wiki', 'Wiki'],
  ['wiki.editar', 'Editar artigos da Wiki', 'Wiki'],
  ['wiki.excluir', 'Excluir artigos da Wiki', 'Wiki'],
  ['onevone.gerenciar', 'Gerenciar todos os 1v1', '1v1'],
  ['onevone.criar', 'Criar e gerenciar 1v1 (como líder)', '1v1'],
  ['onevone.proprios', 'Visualizar seus próprios 1v1', '1v1'],
  ['avaliacoes.gerenciar', 'Gerenciar todas as avaliações', 'Avaliações'],
  ['avaliacoes.realizar', 'Realizar avaliações', 'Avaliações'],
  ['avaliacoes.proprias', 'Visualizar suas próprias avaliações', 'Avaliações'],
];

const PERFIS = {
  'Administrador': { sistema: true, descricao: 'Acesso total ao sistema', perms: PERMISSOES.map((p) => p[0]) },
  'Líder': { descricao: 'Gerencia a equipe, 1v1 e avaliações', perms: ['equipe.visualizar', 'onevone.criar', 'avaliacoes.realizar', 'wiki.acessar'] },
  'Operador': { descricao: 'Acesso aos próprios dados e à Wiki', perms: ['wiki.acessar', 'onevone.proprios', 'avaliacoes.proprias'] },
};

async function seed(db, soBase) {
  const schema = fs.readFileSync(path.join(__dirname, '..', 'schema.sql'), 'utf8');
  if (db.exec) await db.exec(schema); else await db.query(schema); // exec: PGlite
  console.log('Schema aplicado.');

  for (const [nome, cat, ordem] of CARGOS)
    await db.query('INSERT INTO cargos (nome, categoria, ordem) VALUES ($1,$2,$3) ON CONFLICT (nome) DO NOTHING', [nome, cat, ordem]);
  for (const [codigo, desc, modulo] of PERMISSOES)
    await db.query('INSERT INTO permissoes (codigo, descricao, modulo) VALUES ($1,$2,$3) ON CONFLICT (codigo) DO UPDATE SET descricao=EXCLUDED.descricao, modulo=EXCLUDED.modulo', [codigo, desc, modulo]);
  for (const [nome, p] of Object.entries(PERFIS)) {
    const { rows } = await db.query(
      `INSERT INTO perfis (nome, descricao, sistema) VALUES ($1,$2,$3)
       ON CONFLICT (nome) DO UPDATE SET descricao=EXCLUDED.descricao RETURNING id, (xmax = 0) AS novo`, [nome, p.descricao, !!p.sistema]);
    // Só define permissões iniciais na criação (preserva edições feitas no sistema); Administrador sempre completo
    if (rows[0].novo || p.sistema) {
      await db.query('DELETE FROM perfil_permissoes WHERE perfil_id=$1', [rows[0].id]);
      await db.query(`INSERT INTO perfil_permissoes (perfil_id, permissao_id) SELECT $1, id FROM permissoes WHERE codigo = ANY($2::text[])`, [rows[0].id, p.perms]);
    }
  }
  const criterios = ['Disciplina', 'Conhecimento', 'Comunicação', 'Produtividade', 'Trabalho em equipe'];
  for (const [i, nome] of criterios.entries())
    await db.query('INSERT INTO criterios_avaliacao (nome, ordem) VALUES ($1,$2) ON CONFLICT (nome) DO NOTHING', [nome, i + 1]);
  await db.query(`INSERT INTO wikis (nome, descricao) VALUES ('Wiki da Equipe','Base de conhecimento da equipe') ON CONFLICT (nome) DO NOTHING`);

  const id = async (sql, p) => (await db.query(sql, p)).rows[0].id;
  const cargo = (n) => id('SELECT id FROM cargos WHERE nome=$1', [n]);
  const perfil = (n) => id('SELECT id FROM perfis WHERE nome=$1', [n]);
  const addUser = async (nome, email, senha, cargoNome, perfilNome) => {
    const hash = await bcrypt.hash(senha, 10);
    const r = await db.query(
      `INSERT INTO usuarios (nome, email, senha_hash, cargo_id, perfil_id) VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (email) DO NOTHING RETURNING id`, [nome, email, hash, await cargo(cargoNome), await perfil(perfilNome)]);
    return r.rows[0] ? r.rows[0].id : null;
  };

  const adminId = await addUser('Administrador', 'admin@empresa.com', 'admin123', 'Gestor', 'Administrador');
  console.log('Admin: admin@empresa.com / admin123');

  if (!soBase && adminId) {
    const lider = await addUser('Carlos Líder', 'lider@empresa.com', 'lider123', 'Líder', 'Líder');
    const ops = [];
    const nomes = ['Bianca Operadora', 'Diego Operador', 'Elisa Operadora', 'Fabio Operador'];
    for (const [i, n] of nomes.entries())
      ops.push(await addUser(n, `operador${i + 1}@empresa.com`, 'operador123', `Operador ${i + 1}`, 'Operador'));

    const hoje = new Date();
    const d = (mesesAtras, dia = 10) => new Date(hoje.getFullYear(), hoje.getMonth() - mesesAtras, dia).toISOString().slice(0, 10);
    const crit = (await db.query('SELECT id FROM criterios_avaliacao ORDER BY ordem')).rows.map((r) => r.id);
    const base = [[4.5, 5, 4, 3.5, 4], [3, 3.5, 3, 3, 3.5], [4, 4.5, 4.5, 4, 5], [2.5, 3, 3.5, 3, 3]];
    for (const [i, op] of ops.entries())
      for (let m = 3; m >= 1; m--) {
        const notas = base[i].map((n) => Math.min(5, Math.max(1, n - (m - 1) * 0.5 + (i % 2 ? 0.5 : 0))));
        const media = Math.round((notas.reduce((a, b) => a + b, 0) / 5) * 100) / 100;
        const av = await id('INSERT INTO avaliacoes (avaliado_id, avaliador_id, data, media, comentario) VALUES ($1,$2,$3,$4,$5) RETURNING id',
          [op, lider, d(m, 15), media, 'Avaliação de demonstração']);
        for (const [k, c] of crit.entries()) await db.query('INSERT INTO avaliacao_notas VALUES ($1,$2,$3)', [av, c, notas[k]]);
      }
    for (const [i, op] of ops.entries()) {
      await db.query(`INSERT INTO onevones (lider_id, operador_id, data, assunto, pontos_positivos, pontos_melhorar, observacoes, status) VALUES ($1,$2,$3,'Alinhamento mensal','Boa comunicação com o time','Cumprir prazos de entrega','Combinado acompanhamento quinzenal','Realizado')`, [lider, op, d(1, 5 + i)]);
      await db.query(`INSERT INTO onevones (lider_id, operador_id, data, assunto, status) VALUES ($1,$2,$3,'Feedback de desempenho','Agendado')`, [lider, op, d(-1, 8 + i)]);
    }
    const wiki = await id('SELECT id FROM wikis LIMIT 1');
    await db.query(`INSERT INTO wiki_artigos (wiki_id, titulo, conteudo, autor_id) VALUES ($1,'Bem-vindo à Wiki da Equipe','Esta Wiki centraliza processos, normas e orientações da equipe.\n\nUse a busca para encontrar artigos.', $2)`, [wiki, adminId]);
    console.log('Demo: lider@empresa.com / lider123 | operador1@empresa.com / operador123');
  }
}

async function main() {
  // 1) Cria o banco se não existir
  const u = new URL(url);
  const dbName = u.pathname.slice(1);
  u.pathname = '/postgres';
  const admin = new Client({ connectionString: u.toString() });
  await admin.connect();
  const ex = await admin.query('SELECT 1 FROM pg_database WHERE datname=$1', [dbName]);
  if (!ex.rowCount) { await admin.query(`CREATE DATABASE "${dbName.replace(/"/g, '')}"`); console.log('Banco criado:', dbName); }
  await admin.end();

  const db = new Client({ connectionString: url });
  await db.connect();
  await seed(db, soBase);
  await db.end();
  console.log('Concluído.');
}

module.exports = { seed };
if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
