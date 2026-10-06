const express = require('express');
const { query, pool } = require('../db');
const { authenticate, need, wrap } = require('../auth');
const { avalScope } = require('../scopes');

const r = express.Router();
r.use(authenticate, need('avaliacoes.gerenciar', 'avaliacoes.realizar', 'avaliacoes.proprias'));

const canWrite = (req) => req.can('avaliacoes.gerenciar') || req.can('avaliacoes.realizar');
const NOTAS_VALIDAS = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];

r.get('/criterios', wrap(async (req, res) => {
  const { rows } = await query('SELECT id, nome FROM criterios_avaliacao WHERE ativo ORDER BY ordem, id');
  res.json(rows);
}));

// Pessoas cujo histórico o usuário pode consultar / avaliar
r.get('/pessoas', wrap(async (req, res) => {
  if (canWrite(req)) {
    const { rows } = await query(
      `SELECT u.id, u.nome, c.nome AS cargo FROM usuarios u JOIN cargos c ON c.id=u.cargo_id
        WHERE u.ativo AND u.id <> $1 ORDER BY u.nome`, [req.user.id]);
    return res.json(rows);
  }
  res.json([{ id: req.user.id, nome: req.user.nome, cargo: req.user.cargo }]);
}));

r.get('/', wrap(async (req, res) => {
  const params = [];
  const where = [avalScope(req, params)];
  if (req.query.avaliado_id) { params.push(req.query.avaliado_id); where.push(`a.avaliado_id = $${params.length}`); }
  const { rows } = await query(
    `SELECT a.id, a.avaliado_id, a.avaliador_id, a.data, a.media::float AS media, a.comentario,
            ad.nome AS avaliado_nome, ar.nome AS avaliador_nome,
            COALESCE((SELECT json_agg(json_build_object('criterio', c.nome, 'nota', n.nota::float) ORDER BY c.ordem, c.id)
                        FROM avaliacao_notas n JOIN criterios_avaliacao c ON c.id = n.criterio_id
                       WHERE n.avaliacao_id = a.id), '[]') AS notas
       FROM avaliacoes a JOIN usuarios ad ON ad.id=a.avaliado_id JOIN usuarios ar ON ar.id=a.avaliador_id
      WHERE ${where.join(' AND ')} ORDER BY a.data DESC, a.id DESC`, params);
  res.json(rows);
}));

// Cria avaliação e calcula a média final automaticamente
r.post('/', need('avaliacoes.gerenciar', 'avaliacoes.realizar'), wrap(async (req, res) => {
  const { avaliado_id, data, comentario, notas } = req.body || {};
  if (!avaliado_id) return res.status(400).json({ erro: 'Selecione o avaliado' });
  if (Number(avaliado_id) === req.user.id) return res.status(400).json({ erro: 'Você não pode avaliar a si mesmo' });
  const alvo = (await query('SELECT 1 FROM usuarios WHERE id=$1 AND ativo', [avaliado_id])).rowCount;
  if (!alvo) return res.status(400).json({ erro: 'Avaliado inválido' });

  const criterios = (await query('SELECT id FROM criterios_avaliacao WHERE ativo')).rows;
  const mapa = notas || {};
  const valores = [];
  for (const c of criterios) {
    const n = Number(mapa[c.id]);
    if (!NOTAS_VALIDAS.includes(n)) return res.status(400).json({ erro: 'Informe uma nota (1 a 5, passos de 0,5) para todos os critérios' });
    valores.push([c.id, n]);
  }
  const media = Math.round((valores.reduce((s, [, n]) => s + n, 0) / valores.length) * 100) / 100;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const ins = await client.query(
      `INSERT INTO avaliacoes (avaliado_id, avaliador_id, data, media, comentario)
       VALUES ($1,$2,COALESCE($3::date, CURRENT_DATE),$4,$5) RETURNING id`,
      [avaliado_id, req.user.id, data || null, media, comentario || null]);
    for (const [cid, n] of valores)
      await client.query('INSERT INTO avaliacao_notas (avaliacao_id, criterio_id, nota) VALUES ($1,$2,$3)', [ins.rows[0].id, cid, n]);
    await client.query('COMMIT');
    res.status(201).json({ id: ins.rows[0].id, media });
  } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
}));

r.delete('/:id', need('avaliacoes.gerenciar', 'avaliacoes.realizar'), wrap(async (req, res) => {
  const { rows } = await query('SELECT avaliador_id FROM avaliacoes WHERE id=$1', [req.params.id]);
  if (!rows[0]) return res.status(404).json({ erro: 'Avaliação não encontrada' });
  if (!req.can('avaliacoes.gerenciar') && rows[0].avaliador_id !== req.user.id) return res.status(403).json({ erro: 'Sem permissão' });
  await query('DELETE FROM avaliacoes WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
}));

module.exports = r;
