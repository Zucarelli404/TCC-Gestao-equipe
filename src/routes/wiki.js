const express = require('express');
const { query } = require('../db');
const { authenticate, need, wrap } = require('../auth');

const r = express.Router();
r.use(authenticate, need('wiki.acessar'));

const canEdit = (req) => req.can('wiki.criar') || req.can('wiki.editar');

r.get('/', wrap(async (req, res) => {
  const params = []; const where = [];
  if (req.query.q) {
    params.push(`%${req.query.q}%`);
    where.push(`(a.titulo ILIKE $${params.length} OR a.conteudo ILIKE $${params.length})`);
  }
  if (!canEdit(req)) where.push(`a.status = 'publicado'`);
  const { rows } = await query(
    `SELECT a.id, a.titulo, left(a.conteudo, 200) AS resumo, a.status, a.criado_em, a.atualizado_em, u.nome AS autor
       FROM wiki_artigos a JOIN usuarios u ON u.id = a.autor_id
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY a.atualizado_em DESC`, params);
  res.json(rows);
}));

r.get('/:id', wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT a.*, u.nome AS autor FROM wiki_artigos a JOIN usuarios u ON u.id = a.autor_id WHERE a.id=$1`, [req.params.id]);
  const a = rows[0];
  if (!a || (a.status !== 'publicado' && !canEdit(req))) return res.status(404).json({ erro: 'Artigo não encontrado' });
  res.json(a);
}));

function valida(b) {
  if (!b.titulo || !b.titulo.trim()) return 'Título é obrigatório';
  if (!b.conteudo || !b.conteudo.trim()) return 'Conteúdo é obrigatório';
  if (b.status && !['rascunho', 'publicado'].includes(b.status)) return 'Status inválido';
  return null;
}

r.post('/', need('wiki.criar'), wrap(async (req, res) => {
  const b = req.body || {};
  const erro = valida(b);
  if (erro) return res.status(400).json({ erro });
  const { rows } = await query(
    `INSERT INTO wiki_artigos (wiki_id, titulo, conteudo, autor_id, status)
     VALUES ((SELECT id FROM wikis ORDER BY id LIMIT 1), $1, $2, $3, $4) RETURNING id`,
    [b.titulo.trim(), b.conteudo, req.user.id, b.status || 'publicado']);
  res.status(201).json({ id: rows[0].id });
}));

r.put('/:id', need('wiki.editar'), wrap(async (req, res) => {
  const b = req.body || {};
  const erro = valida(b);
  if (erro) return res.status(400).json({ erro });
  const { rowCount } = await query(
    `UPDATE wiki_artigos SET titulo=$1, conteudo=$2, status=COALESCE($3, status), atualizado_em=now() WHERE id=$4`,
    [b.titulo.trim(), b.conteudo, b.status || null, req.params.id]);
  if (!rowCount) return res.status(404).json({ erro: 'Artigo não encontrado' });
  res.json({ ok: true });
}));

r.delete('/:id', need('wiki.excluir'), wrap(async (req, res) => {
  await query('DELETE FROM wiki_artigos WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
}));

module.exports = r;
