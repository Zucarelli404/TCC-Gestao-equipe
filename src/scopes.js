// Fragmentos SQL de escopo de visibilidade, baseados em PERMISSÕES (não em cargo).

// 1v1 (alias "o")
function oneScope(req, params, a = 'o') {
  if (req.can('onevone.gerenciar')) return 'TRUE';
  const c = [];
  if (req.can('onevone.criar')) { params.push(req.user.id); c.push(`${a}.lider_id = $${params.length}`); }
  if (req.can('onevone.proprios')) { params.push(req.user.id); c.push(`${a}.operador_id = $${params.length}`); }
  return c.length ? `(${c.join(' OR ')})` : 'FALSE';
}

// Avaliações (alias "a")
function avalScope(req, params, a = 'a') {
  if (req.can('avaliacoes.gerenciar')) return 'TRUE';
  const c = [];
  if (req.can('avaliacoes.realizar')) { params.push(req.user.id); c.push(`${a}.avaliador_id = $${params.length}`); }
  if (req.can('avaliacoes.proprias')) { params.push(req.user.id); c.push(`${a}.avaliado_id = $${params.length}`); }
  return c.length ? `(${c.join(' OR ')})` : 'FALSE';
}

module.exports = { oneScope, avalScope };
