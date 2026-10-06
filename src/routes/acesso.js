const express = require('express');
const bcrypt = require('bcryptjs');
const { query, pool, DEMO } = require('../db');
const { sign, authenticate, need, wrap } = require('../auth');

const r = express.Router();

r.get('/config', (req, res) => res.json({ demo: DEMO }));

// ---------- Login / sessão ----------
r.post('/auth/login', wrap(async (req, res) => {
  const { email, senha } = req.body || {};
  if (!email || !senha) return res.status(400).json({ erro: 'Informe e-mail e senha' });
  const { rows } = await query('SELECT id, senha_hash, ativo FROM usuarios WHERE lower(email) = lower($1)', [email]);
  const u = rows[0];
  if (!u || !(await bcrypt.compare(senha, u.senha_hash))) return res.status(401).json({ erro: 'E-mail ou senha inválidos' });
  if (!u.ativo) return res.status(403).json({ erro: 'Usuário inativo' });
  res.json({ token: sign(u.id) });
}));

r.get('/auth/me', authenticate, (req, res) => res.json(req.user));

// ---------- Usuários / Equipe ----------
const usersAuth = [authenticate, need('equipe.visualizar', 'usuarios.gerenciar')];

r.get('/usuarios', usersAuth, wrap(async (req, res) => {
  const { q, cargo_id, ativo } = req.query;
  const params = []; const where = [];
  if (q) { params.push(`%${q}%`); where.push(`(u.nome ILIKE $${params.length} OR u.email ILIKE $${params.length})`); }
  if (cargo_id) { params.push(cargo_id); where.push(`u.cargo_id = $${params.length}`); }
  if (ativo === 'true' || ativo === 'false') { params.push(ativo === 'true'); where.push(`u.ativo = $${params.length}`); }
  const { rows } = await query(
    `SELECT u.id, u.nome, u.email, u.ativo, u.data_cadastro, u.cargo_id, c.nome AS cargo, u.perfil_id, p.nome AS perfil
       FROM usuarios u JOIN cargos c ON c.id = u.cargo_id JOIN perfis p ON p.id = u.perfil_id
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY c.ordem, u.nome`, params);
  res.json(rows);
}));

function validarUsuario(b, criando) {
  if (!b.nome || !b.nome.trim()) return 'Nome é obrigatório';
  if (!b.email || !/^\S+@\S+\.\S+$/.test(b.email)) return 'E-mail inválido';
  if (!b.cargo_id) return 'Cargo é obrigatório';
  if (!b.perfil_id) return 'Perfil é obrigatório';
  if (criando && (!b.senha || b.senha.length < 6)) return 'Senha deve ter ao menos 6 caracteres';
  if (!criando && b.senha && b.senha.length < 6) return 'Senha deve ter ao menos 6 caracteres';
  return null;
}

r.post('/usuarios', authenticate, need('usuarios.gerenciar'), wrap(async (req, res) => {
  const b = req.body || {};
  const erro = validarUsuario(b, true);
  if (erro) return res.status(400).json({ erro });
  const hash = await bcrypt.hash(b.senha, 10);
  const { rows } = await query(
    `INSERT INTO usuarios (nome, email, senha_hash, cargo_id, perfil_id, ativo)
     VALUES ($1, lower($2), $3, $4, $5, $6) RETURNING id`,
    [b.nome.trim(), b.email.trim(), hash, b.cargo_id, b.perfil_id, b.ativo !== false]);
  res.status(201).json({ id: rows[0].id });
}));

r.put('/usuarios/:id', authenticate, need('usuarios.gerenciar'), wrap(async (req, res) => {
  const b = req.body || {};
  const erro = validarUsuario(b, false);
  if (erro) return res.status(400).json({ erro });
  const id = Number(req.params.id);
  if (id === req.user.id && b.ativo === false) return res.status(400).json({ erro: 'Você não pode desativar a si mesmo' });
  const hash = b.senha ? await bcrypt.hash(b.senha, 10) : null;
  const { rowCount } = await query(
    `UPDATE usuarios SET nome=$1, email=lower($2), cargo_id=$3, perfil_id=$4,
            ativo = COALESCE($5, ativo), senha_hash = COALESCE($6, senha_hash)
      WHERE id=$7`,
    [b.nome.trim(), b.email.trim(), b.cargo_id, b.perfil_id, typeof b.ativo === 'boolean' ? b.ativo : null, hash, id]);
  if (!rowCount) return res.status(404).json({ erro: 'Usuário não encontrado' });
  res.json({ ok: true });
}));

r.patch('/usuarios/:id/status', authenticate, need('usuarios.gerenciar'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  const ativo = !!(req.body || {}).ativo;
  if (id === req.user.id && !ativo) return res.status(400).json({ erro: 'Você não pode desativar a si mesmo' });
  const { rowCount } = await query('UPDATE usuarios SET ativo=$1 WHERE id=$2', [ativo, id]);
  if (!rowCount) return res.status(404).json({ erro: 'Usuário não encontrado' });
  res.json({ ok: true });
}));

// ---------- Cargos (apenas informação organizacional) ----------
r.get('/cargos', authenticate, wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT c.*, (SELECT count(*)::int FROM usuarios u WHERE u.cargo_id = c.id) AS total_usuarios
       FROM cargos c ORDER BY ordem, nome`);
  res.json(rows);
}));

r.post('/cargos', authenticate, need('cargos.gerenciar'), wrap(async (req, res) => {
  const { nome, categoria, ordem } = req.body || {};
  if (!nome || !['gestor', 'lider', 'operador'].includes(categoria)) return res.status(400).json({ erro: 'Nome e categoria válidos são obrigatórios' });
  const { rows } = await query('INSERT INTO cargos (nome, categoria, ordem) VALUES ($1,$2,$3) RETURNING id', [nome.trim(), categoria, Number(ordem) || 99]);
  res.status(201).json({ id: rows[0].id });
}));

r.put('/cargos/:id', authenticate, need('cargos.gerenciar'), wrap(async (req, res) => {
  const { nome, categoria, ordem } = req.body || {};
  if (!nome || !['gestor', 'lider', 'operador'].includes(categoria)) return res.status(400).json({ erro: 'Nome e categoria válidos são obrigatórios' });
  await query('UPDATE cargos SET nome=$1, categoria=$2, ordem=$3 WHERE id=$4', [nome.trim(), categoria, Number(ordem) || 99, req.params.id]);
  res.json({ ok: true });
}));

r.delete('/cargos/:id', authenticate, need('cargos.gerenciar'), wrap(async (req, res) => {
  const { rows } = await query('SELECT count(*)::int n FROM usuarios WHERE cargo_id=$1', [req.params.id]);
  if (rows[0].n) return res.status(409).json({ erro: 'Cargo em uso por usuários' });
  await query('DELETE FROM cargos WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
}));

// ---------- Perfis e permissões ----------
r.get('/perfis', authenticate, need('perfis.gerenciar', 'permissoes.gerenciar', 'usuarios.gerenciar'), wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT p.*, (SELECT count(*)::int FROM usuarios u WHERE u.perfil_id = p.id) AS total_usuarios,
            COALESCE((SELECT array_agg(pe.codigo ORDER BY pe.codigo) FROM perfil_permissoes pp
                       JOIN permissoes pe ON pe.id = pp.permissao_id WHERE pp.perfil_id = p.id), '{}') AS permissoes
       FROM perfis p ORDER BY p.id`);
  res.json(rows);
}));

r.get('/permissoes', authenticate, need('perfis.gerenciar', 'permissoes.gerenciar'), wrap(async (req, res) => {
  const { rows } = await query('SELECT * FROM permissoes ORDER BY modulo, id');
  res.json(rows);
}));

r.post('/perfis', authenticate, need('perfis.gerenciar'), wrap(async (req, res) => {
  const { nome, descricao } = req.body || {};
  if (!nome || !nome.trim()) return res.status(400).json({ erro: 'Nome é obrigatório' });
  const { rows } = await query('INSERT INTO perfis (nome, descricao) VALUES ($1,$2) RETURNING id', [nome.trim(), descricao || null]);
  res.status(201).json({ id: rows[0].id });
}));

r.put('/perfis/:id', authenticate, need('perfis.gerenciar'), wrap(async (req, res) => {
  const { nome, descricao } = req.body || {};
  if (!nome || !nome.trim()) return res.status(400).json({ erro: 'Nome é obrigatório' });
  await query('UPDATE perfis SET nome=$1, descricao=$2 WHERE id=$3', [nome.trim(), descricao || null, req.params.id]);
  res.json({ ok: true });
}));

r.delete('/perfis/:id', authenticate, need('perfis.gerenciar'), wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT p.sistema, (SELECT count(*)::int FROM usuarios u WHERE u.perfil_id = p.id) AS n FROM perfis p WHERE p.id=$1`, [req.params.id]);
  if (!rows[0]) return res.status(404).json({ erro: 'Perfil não encontrado' });
  if (rows[0].sistema) return res.status(409).json({ erro: 'Perfil do sistema não pode ser excluído' });
  if (rows[0].n) return res.status(409).json({ erro: 'Perfil em uso por usuários' });
  await query('DELETE FROM perfis WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
}));

// Marcar/desmarcar permissões de um perfil
r.put('/perfis/:id/permissoes', authenticate, need('permissoes.gerenciar'), wrap(async (req, res) => {
  const codigos = (req.body || {}).permissoes;
  if (!Array.isArray(codigos)) return res.status(400).json({ erro: 'Lista de permissões inválida' });
  const perfil = (await query('SELECT sistema FROM perfis WHERE id=$1', [req.params.id])).rows[0];
  if (!perfil) return res.status(404).json({ erro: 'Perfil não encontrado' });
  if (perfil.sistema) return res.status(409).json({ erro: 'As permissões do perfil Administrador são protegidas' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM perfil_permissoes WHERE perfil_id=$1', [req.params.id]);
    await client.query(
      `INSERT INTO perfil_permissoes (perfil_id, permissao_id)
       SELECT $1, id FROM permissoes WHERE codigo = ANY($2::text[])`, [req.params.id, codigos]);
    await client.query('COMMIT');
  } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
  res.json({ ok: true });
}));

module.exports = r;
