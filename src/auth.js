const jwt = require('jsonwebtoken');
const { query } = require('./db');

const SECRET = process.env.JWT_SECRET || 'dev-secret-gestao-equipes';

const sign = (id) => jwt.sign({ id }, SECRET, { expiresIn: '8h' });

// Carrega usuário + permissões do PERFIL a cada requisição
// (alterações de perfil/permissões valem imediatamente).
async function loadUser(id) {
  const { rows } = await query(
    `SELECT u.id, u.nome, u.email, u.ativo, u.cargo_id, c.nome AS cargo, c.categoria,
            u.perfil_id, p.nome AS perfil
       FROM usuarios u
       JOIN cargos c ON c.id = u.cargo_id
       JOIN perfis p ON p.id = u.perfil_id
      WHERE u.id = $1`, [id]);
  const u = rows[0];
  if (!u || !u.ativo) return null;
  const perms = await query(
    `SELECT pe.codigo FROM perfil_permissoes pp
       JOIN permissoes pe ON pe.id = pp.permissao_id
      WHERE pp.perfil_id = $1`, [u.perfil_id]);
  u.permissoes = perms.rows.map((r) => r.codigo);
  return u;
}

async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ erro: 'Não autenticado' });
    const payload = jwt.verify(token, SECRET);
    const user = await loadUser(payload.id);
    if (!user) return res.status(401).json({ erro: 'Sessão inválida ou usuário inativo' });
    const set = new Set(user.permissoes);
    req.user = user;
    req.can = (code) => set.has(code);
    next();
  } catch (e) {
    res.status(401).json({ erro: 'Sessão inválida' });
  }
}

// Exige ao menos UMA das permissões informadas
const need = (...codes) => (req, res, next) => {
  if (codes.some((c) => req.can(c))) return next();
  res.status(403).json({ erro: 'Sem permissão para esta ação' });
};

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

module.exports = { sign, loadUser, authenticate, need, wrap };
