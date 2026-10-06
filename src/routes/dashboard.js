const express = require('express');
const { query } = require('../db');
const { authenticate, wrap } = require('../auth');
const { oneScope, avalScope } = require('../scopes');

const r = express.Router();
r.use(authenticate);

// Cada bloco só é retornado se o PERFIL do usuário permitir
r.get('/', wrap(async (req, res) => {
  const out = { usuarios: null, onevone: null, avaliacoes: null };

  if (req.can('equipe.visualizar') || req.can('usuarios.gerenciar')) {
    const { rows } = await query(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE c.categoria='gestor')::int AS gestores,
              count(*) FILTER (WHERE c.categoria='lider')::int AS lideres,
              count(*) FILTER (WHERE c.categoria='operador')::int AS operadores
         FROM usuarios u JOIN cargos c ON c.id=u.cargo_id WHERE u.ativo`);
    out.usuarios = rows[0];
  }

  if (req.can('onevone.gerenciar') || req.can('onevone.criar') || req.can('onevone.proprios')) {
    const params = [];
    const sc = oneScope(req, params);
    const { rows } = await query(
      `SELECT count(*) FILTER (WHERE o.status='Realizado')::int AS realizados,
              count(*) FILTER (WHERE o.status='Agendado')::int AS pendentes
         FROM onevones o WHERE ${sc}`, params);
    out.onevone = rows[0];
  }

  if (req.can('avaliacoes.gerenciar') || req.can('avaliacoes.realizar') || req.can('avaliacoes.proprias')) {
    const params = [];
    const sc = avalScope(req, params);
    const { rows } = await query(`SELECT count(*)::int AS realizadas FROM avaliacoes a WHERE ${sc}`, params);
    out.avaliacoes = { realizadas: rows[0].realizadas, pendentes: null };
    // Pendentes = pessoas ativas sem avaliação no mês corrente
    if (req.can('avaliacoes.gerenciar') || req.can('avaliacoes.realizar')) {
      const p = await query(
        `SELECT count(*)::int AS n FROM usuarios u JOIN cargos c ON c.id=u.cargo_id
          WHERE u.ativo AND c.categoria='operador' AND u.id <> $1
            AND NOT EXISTS (SELECT 1 FROM avaliacoes a WHERE a.avaliado_id=u.id
                             AND date_trunc('month', a.data) = date_trunc('month', CURRENT_DATE))`, [req.user.id]);
      out.avaliacoes.pendentes = p.rows[0].n;
    }
  }
  res.json(out);
}));

module.exports = r;
