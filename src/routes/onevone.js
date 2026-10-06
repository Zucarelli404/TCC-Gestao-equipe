const express = require('express');
const { query } = require('../db');
const { authenticate, need, wrap } = require('../auth');
const { oneScope } = require('../scopes');

const r = express.Router();
r.use(authenticate, need('onevone.gerenciar', 'onevone.criar', 'onevone.proprios'));

const canWrite = (req) => req.can('onevone.gerenciar') || req.can('onevone.criar');
const STATUS = ['Agendado', 'Realizado', 'Cancelado'];

// Pessoas disponíveis para os formulários
r.get('/opcoes', need('onevone.gerenciar', 'onevone.criar'), wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT u.id, u.nome, c.nome AS cargo, c.categoria FROM usuarios u JOIN cargos c ON c.id=u.cargo_id
      WHERE u.ativo ORDER BY u.nome`);
  res.json({
    lideres: rows.filter((u) => u.categoria !== 'operador'),
    operadores: rows.filter((u) => u.categoria === 'operador'),
    eu: req.user.id,
  });
}));

r.get('/', wrap(async (req, res) => {
  const params = [];
  const where = [oneScope(req, params)];
  const { operador_id, status, q } = req.query;
  if (operador_id) { params.push(operador_id); where.push(`o.operador_id = $${params.length}`); }
  if (status && STATUS.includes(status)) { params.push(status); where.push(`o.status = $${params.length}`); }
  if (q) { params.push(`%${q}%`); where.push(`(o.assunto ILIKE $${params.length} OR op.nome ILIKE $${params.length})`); }
  const { rows } = await query(
    `SELECT o.*, l.nome AS lider_nome, op.nome AS operador_nome
       FROM onevones o JOIN usuarios l ON l.id=o.lider_id JOIN usuarios op ON op.id=o.operador_id
      WHERE ${where.join(' AND ')} ORDER BY o.data DESC, o.id DESC`, params);
  res.json(rows);
}));

async function valida(req, b) {
  if (!b.operador_id) return 'Operador é obrigatório';
  if (!b.data) return 'Data é obrigatória';
  if (!b.assunto || !b.assunto.trim()) return 'Assunto é obrigatório';
  if (!STATUS.includes(b.status)) return 'Status inválido';
  const op = (await query(`SELECT c.categoria FROM usuarios u JOIN cargos c ON c.id=u.cargo_id WHERE u.id=$1`, [b.operador_id])).rows[0];
  if (!op || op.categoria !== 'operador') return 'O usuário selecionado não é um operador';
  if (Number(b.lider_id) === Number(b.operador_id)) return 'Líder e operador devem ser diferentes';
  return null;
}

// Quem só possui "criar" é sempre o líder responsável
const liderDe = (req, b) => (req.can('onevone.gerenciar') && b.lider_id ? Number(b.lider_id) : req.user.id);

r.post('/', need('onevone.gerenciar', 'onevone.criar'), wrap(async (req, res) => {
  const b = req.body || {};
  b.lider_id = liderDe(req, b);
  const erro = await valida(req, b);
  if (erro) return res.status(400).json({ erro });
  const { rows } = await query(
    `INSERT INTO onevones (lider_id, operador_id, data, assunto, pontos_positivos, pontos_melhorar, observacoes, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [b.lider_id, b.operador_id, b.data, b.assunto.trim(), b.pontos_positivos || null, b.pontos_melhorar || null, b.observacoes || null, b.status]);
  res.status(201).json({ id: rows[0].id });
}));

async function podeAlterar(req, id) {
  const { rows } = await query('SELECT lider_id FROM onevones WHERE id=$1', [id]);
  if (!rows[0]) return 404;
  if (req.can('onevone.gerenciar')) return 200;
  if (req.can('onevone.criar') && rows[0].lider_id === req.user.id) return 200;
  return 403;
}

r.put('/:id', need('onevone.gerenciar', 'onevone.criar'), wrap(async (req, res) => {
  const st = await podeAlterar(req, req.params.id);
  if (st !== 200) return res.status(st).json({ erro: st === 404 ? 'Registro não encontrado' : 'Sem permissão para este 1v1' });
  const b = req.body || {};
  b.lider_id = liderDe(req, b);
  const erro = await valida(req, b);
  if (erro) return res.status(400).json({ erro });
  await query(
    `UPDATE onevones SET lider_id=$1, operador_id=$2, data=$3, assunto=$4, pontos_positivos=$5,
            pontos_melhorar=$6, observacoes=$7, status=$8 WHERE id=$9`,
    [b.lider_id, b.operador_id, b.data, b.assunto.trim(), b.pontos_positivos || null, b.pontos_melhorar || null, b.observacoes || null, b.status, req.params.id]);
  res.json({ ok: true });
}));

r.delete('/:id', need('onevone.gerenciar', 'onevone.criar'), wrap(async (req, res) => {
  const st = await podeAlterar(req, req.params.id);
  if (st !== 200) return res.status(st).json({ erro: st === 404 ? 'Registro não encontrado' : 'Sem permissão para este 1v1' });
  await query('DELETE FROM onevones WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
}));

module.exports = r;
