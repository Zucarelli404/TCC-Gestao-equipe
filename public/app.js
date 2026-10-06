/* Gestão de Equipes — front-end (SPA vanilla) */
const $app = document.getElementById('app');
const A = (window.A = {}); // ações chamadas por onclick
let token = localStorage.getItem('token');
let me = null;

// ---------- utilidades ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const can = (...codes) => !!me && codes.some((c) => me.permissoes.includes(c));
const fmtDate = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '');
const fmtDT = (d) => (d ? new Date(d).toLocaleString('pt-BR') : '');
const nota = (n, dec = 1) => Number(n).toFixed(dec).replace('.', ',');

async function api(path, opts = {}) {
  const res = await fetch('/api' + path, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token) { logout(); throw new Error('Sessão expirada'); }
  if (!res.ok) throw new Error(data.erro || 'Erro na requisição');
  return data;
}

function toast(msg, err) {
  const el = document.createElement('div');
  el.className = 'toast' + (err ? ' err' : '');
  el.textContent = msg;
  document.getElementById('toast').appendChild(el);
  setTimeout(() => el.remove(), 3500);
}
const guard = (fn) => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message, true); } };

function modal(title, body, onSave, saveLabel = 'Salvar') {
  closeModal();
  const o = document.createElement('div');
  o.className = 'overlay'; o.id = 'modal';
  o.innerHTML = `<div class="modal"><h2>${esc(title)}</h2><form id="mform">${body}
    <div class="modal-foot"><button type="button" class="btn sec" onclick="closeModal()">${onSave ? 'Cancelar' : 'Fechar'}</button>
    ${onSave ? `<button class="btn">${saveLabel}</button>` : ''}</div></form></div>`;
  document.body.appendChild(o);
  o.addEventListener('mousedown', (e) => { if (e.target === o) closeModal(); });
  document.getElementById('mform').addEventListener('submit', guard(async (e) => {
    e.preventDefault();
    if (onSave) await onSave(Object.fromEntries(new FormData(e.target)));
  }));
}
window.closeModal = () => { const m = document.getElementById('modal'); if (m) m.remove(); };

// ---------- estrelas ----------
const fills = (v) => [1, 2, 3, 4, 5].map((i) => (v >= i ? 100 : v >= i - 0.5 ? 50 : 0));
const starsRO = (v) => fills(v).map((f) => `<span class="star ro" style="--fill:${f}%"></span>`).join('');
const starsInput = (key, v) => fills(v).map((f, i) =>
  `<span class="star" style="--fill:${f}%"><span class="h l" onclick="A.setNota(${key},${i + 0.5})"></span><span class="h r" onclick="A.setNota(${key},${i + 1})"></span></span>`).join('');

// ---------- login ----------
function renderLogin() {
  const saved = localStorage.getItem('lastEmail') || '';
  $app.innerHTML = `<div class="lg">
    <div class="lg-art" aria-hidden="true"><div class="pic"></div><div class="lg-scan"></div>
      ${Array.from({ length: 22 }, () => `<i class="lg-dot" style="left:${Math.random() * 100}%;animation-duration:${6 + Math.random() * 8}s;animation-delay:${-Math.random() * 10}s"></i>`).join('')}</div>
    <svg class="lg-edge" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="lgg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22d3ee"/><stop offset="1" stop-color="#8b5cf6"/></linearGradient></defs><line x1="60" y1="0" x2="44" y2="100"/></svg>
    <div class="lg-brandtxt"><b>⌘</b> Gestão de Equipes</div>
    <div class="lg-tag"><h2>Controle total da sua equipe, <em>em tempo real.</em></h2><p id="ltype"></p></div>
    <section class="lg-form-side">
      <form class="lg-card" id="lf" novalidate>
        <div class="lg-mobile-logo">👥 Gestão de Equipes</div>
        <h1>Bem-vindo de volta</h1>
        <p class="muted">Entre com suas credenciais para continuar.</p>
        <div class="lg-alert" id="lerr" role="alert" hidden></div>
        <label for="lemail">E-mail</label>
        <div class="lg-field"><span>✉</span><input id="lemail" name="email" type="email" autocomplete="username" placeholder="voce@empresa.com" value="${esc(saved)}" required></div>
        <label for="lsenha">Senha</label>
        <div class="lg-field"><span>🔒</span><input id="lsenha" name="senha" type="password" autocomplete="current-password" placeholder="Sua senha" required>
          <button type="button" class="lg-eye" id="leye" aria-label="Mostrar senha">👁</button></div>
        <div class="lg-caps" id="lcaps" hidden>⚠ Caps Lock ativado</div>
        <label class="check lg-remember"><input type="checkbox" id="lrem" ${saved ? 'checked' : ''}> Lembrar meu e-mail</label>
        <button class="btn lg-submit" id="lbtn"><span class="lg-spin" hidden></span><b>Entrar</b></button>
        <p class="lg-help muted">Esqueceu a senha? Contate o administrador do sistema.</p>
        <div class="lg-demo" id="ldemo" hidden></div>
      </form>
    </section>
  </div>`;
  const $ = (id) => document.getElementById(id);
  const senha = $('lsenha'), err = $('lerr');
  const frases = ['> perfis e permissões configuráveis', '> reuniões 1v1 e histórico', '> avaliações com evolução de desempenho', '> wiki centralizada da equipe'];
  let fi = 0, ci = 0, del = false;
  (function type() {
    const el = document.getElementById('ltype');
    if (!el) return; // tela de login foi removida
    const f = frases[fi];
    ci += del ? -1 : 1;
    el.textContent = f.slice(0, ci);
    let t = del ? 25 : 55;
    if (!del && ci === f.length) { del = true; t = 1400; }
    else if (del && ci === 0) { del = false; fi = (fi + 1) % frases.length; t = 400; }
    setTimeout(type, t);
  })();
  $('leye').onclick = () => { const s = senha.type === 'password'; senha.type = s ? 'text' : 'password'; $('leye').textContent = s ? '🙈' : '👁'; };
  senha.addEventListener('keyup', (e) => { $('lcaps').hidden = !(e.getModifierState && e.getModifierState('CapsLock')); });
  $('lf').addEventListener('submit', async (e) => {
    e.preventDefault();
    err.hidden = true;
    const email = $('lemail').value.trim();
    if (!email || !senha.value) { err.textContent = 'Informe e-mail e senha.'; err.hidden = false; return; }
    const btn = $('lbtn'); btn.disabled = true; btn.querySelector('.lg-spin').hidden = false; btn.querySelector('b').textContent = 'Entrando...';
    try {
      const r = await api('/auth/login', { method: 'POST', body: { email, senha: senha.value } });
      if ($('lrem').checked) localStorage.setItem('lastEmail', email); else localStorage.removeItem('lastEmail');
      token = r.token; localStorage.setItem('token', token);
      await boot();
    } catch (ex) {
      err.textContent = ex.message; err.hidden = false;
      btn.disabled = false; btn.querySelector('.lg-spin').hidden = true; btn.querySelector('b').textContent = 'Entrar';
      senha.value = ''; senha.focus();
    }
  });
  (saved ? senha : $('lemail')).focus();
  api('/config').then((c) => {
    if (!c.demo) return;
    const contas = [['Administrador', 'admin@empresa.com', 'admin123'], ['Líder', 'lider@empresa.com', 'lider123'], ['Operador', 'operador1@empresa.com', 'operador123']];
    const box = $('ldemo'); if (!box) return;
    box.hidden = false;
    box.innerHTML = `<div class="lg-demo-t">⚡ Modo demonstração — acesso rápido</div><div class="lg-demo-b">${contas.map((c, i) => `<button type="button" data-i="${i}">${c[0]}</button>`).join('')}</div>`;
    box.querySelectorAll('button').forEach((b) => (b.onclick = () => {
      const c = contas[b.dataset.i];
      $('lemail').value = c[1]; senha.value = c[2];
      $('lf').requestSubmit();
    }));
  }).catch(() => {});
}
function logout() { token = null; me = null; localStorage.removeItem('token'); renderLogin(); }
window.logout = logout;

// ---------- layout / roteamento ----------
// Estrutura em 3 níveis: Categoria (Top Bar) → Grupo / Subtópico → Item (Sidebar exclusiva da categoria)
const AV = ['avaliacoes.gerenciar', 'avaliacoes.realizar', 'avaliacoes.proprias'];
const OV = ['onevone.gerenciar', 'onevone.criar', 'onevone.proprios'];
const NAV = [
  {
    id: 'inicio',
    label: 'Visão Geral',
    kw: 'INÍCIO',
    icon: '◈',
    groups: [
      {
        title: 'Painel Executivo',
        items: [
          { id: 'dashboard', label: 'Dashboard', kw: 'PAINEL', icon: '▦', perms: null, page: pDashboard },
          { id: 'visao-equipe', label: 'Força de Trabalho', kw: 'EQUIPE', icon: '☷', perms: ['equipe.visualizar', 'usuarios.gerenciar'], page: (el) => pDashboard(el, { secao: 'equipe' }) }
        ]
      }
    ]
  },
  {
    id: 'pessoas',
    label: 'Gestão de Pessoas',
    kw: 'EQUIPE',
    icon: '👥',
    groups: [
      {
        title: 'Colaboradores',
        items: [
          { id: 'membros', label: 'Membros da Equipe', kw: 'MEMBROS', icon: '👥', perms: ['equipe.visualizar', 'usuarios.gerenciar'], page: (el) => pEquipe(el) },
          { id: 'novo-membro', label: 'Novo Colaborador', kw: 'NOVO', icon: '＋', perms: ['usuarios.gerenciar'], page: (el) => pEquipe(el, { abrirForm: true }) }
        ]
      },
      {
        title: 'Estrutura',
        items: [
          { id: 'cargos', label: 'Cargos & Hierarquia', kw: 'CARGOS', icon: '✦', perms: ['cargos.gerenciar'], page: pCargos }
        ]
      }
    ]
  },
  {
    id: 'acesso',
    label: 'Governança & Acesso',
    kw: 'ACESSO',
    icon: '🔒',
    groups: [
      {
        title: 'Políticas de Acesso',
        items: [
          { id: 'perfis', label: 'Perfis de Acesso', kw: 'PERFIS', icon: '⚿', perms: ['perfis.gerenciar', 'permissoes.gerenciar'], page: pPerfis },
          { id: 'novo-perfil', label: 'Criar Perfil', kw: 'NOVO', icon: '＋', perms: ['perfis.gerenciar'], page: (el) => pPerfis(el, { abrirForm: true }) }
        ]
      }
    ]
  },
  {
    id: 'wiki',
    label: 'Base de Conhecimento',
    kw: 'WIKI',
    icon: '📄',
    groups: [
      {
        title: 'Documentação',
        items: [
          { id: 'artigos', label: 'Todos os Artigos', kw: 'ARTIGOS', icon: '☰', perms: ['wiki.acessar'], page: (el) => pWiki(el) },
          { id: 'novo-artigo', label: 'Publicar Artigo', kw: 'NOVO', icon: '＋', perms: ['wiki.criar'], page: (el) => pWiki(el, { abrirForm: true }) }
        ]
      },
      {
        title: 'Filtros',
        items: [
          { id: 'publicados', label: 'Publicados', kw: 'PUBL', icon: '✓', perms: ['wiki.acessar'], page: (el) => pWiki(el, { status: 'publicado' }) },
          { id: 'rascunhos', label: 'Rascunhos', kw: 'RASC', icon: '✎', perms: ['wiki.criar', 'wiki.editar'], page: (el) => pWiki(el, { status: 'rascunho' }) }
        ]
      }
    ]
  },
  {
    id: 'reunioes',
    label: 'Reuniões 1v1',
    kw: '1v1',
    icon: '💬',
    groups: [
      {
        title: 'Gestão 1v1',
        items: [
          { id: 'todos', label: 'Histórico de 1v1', kw: 'TODAS', icon: '☰', perms: OV, page: (el) => pOneVone(el) },
          { id: 'novo', label: 'Agendar 1v1', kw: 'AGENDAR', icon: '＋', perms: ['onevone.gerenciar', 'onevone.criar'], page: (el) => pOneVone(el, { abrirForm: true }) }
        ]
      },
      {
        title: 'Status',
        items: [
          { id: 'agendados', label: 'Agendadas', kw: 'AGEND', icon: '◷', perms: OV, page: (el) => pOneVone(el, { status: 'Agendado' }) },
          { id: 'realizados', label: 'Realizadas', kw: 'CONCL', icon: '✓', perms: OV, page: (el) => pOneVone(el, { status: 'Realizado' }) },
          { id: 'cancelados', label: 'Canceladas', kw: 'CANC', icon: '✕', perms: OV, page: (el) => pOneVone(el, { status: 'Cancelado' }) }
        ]
      }
    ]
  },
  {
    id: 'desempenho',
    label: 'Desempenho & Avaliações',
    kw: 'NOTAS',
    icon: '★',
    groups: [
      {
        title: 'Ciclo Regimental',
        items: [
          { id: 'avaliacoes', label: 'Quadro de Avaliações', kw: 'AVAL', icon: '☰', perms: AV, page: (el) => pAvaliacoes(el) },
          { id: 'nova', label: 'Nova Avaliação', kw: 'NOVA', icon: '＋', perms: ['avaliacoes.gerenciar', 'avaliacoes.realizar'], page: (el) => pAvaliacoes(el, { abrirForm: true }) }
        ]
      },
      {
        title: 'Acompanhamento',
        items: [
          { id: 'historico', label: 'Curva Evolutiva', kw: 'CURVA', icon: '↗', perms: AV, page: pHistorico }
        ]
      }
    ]
  }
];

const okItem = (i) => !i.perms || can(...i.perms);
// Filtra a árvore pelo que o PERFIL do usuário permite
const visibleNav = () => NAV.map((c) => ({
  ...c,
  groups: c.groups.map((g) => ({
    ...g,
    items: g.items.filter(okItem)
  })).filter((g) => g.items.length)
})).filter((c) => c.groups.length);

const firstItem = (c) => c.groups[0].items[0];

function renderShell(cat, item) {
  const nav = visibleNav();
  const ini = me.nome.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  const collapsed = localStorage.getItem('side_collapsed') === 'true';

  $app.innerHTML = `<header class="tb">
      <div class="tb-left">
        <button class="tb-burger" onclick="document.getElementById('side').classList.toggle('open')" aria-label="Menu Lateral">☰</button>
        <a class="tb-brand" href="#/inicio/dashboard">
          <span class="tb-brand-icon">⌘</span>
          <div class="tb-brand-text">
            <b>Gestão de Equipes</b>
            <span class="tb-brand-sub">SISTEMA</span>
          </div>
        </a>
      </div>
      <nav class="tb-cats" aria-label="Categorias do Sistema">
        ${nav.map((c) => `
          <a href="#/${c.id}/${firstItem(c).id}" class="tb-cat-item ${c.id === cat.id ? 'active' : ''}">
            <i class="cat-ic">${c.icon}</i>
            <span class="cat-kw">${esc(c.kw)}</span>
            <span class="cat-name">${esc(c.label)}</span>
          </a>
        `).join('')}
      </nav>
      <div class="tb-user" id="tbu">
        <button class="tb-chip" onclick="A.userMenu(event)">
          <span class="av">${esc(ini)}</span>
          <span class="who">
            <b>${esc(me.nome)}</b>
            <small>${esc(me.cargo)} · <span class="perfil-tag">${esc(me.perfil)}</span></small>
          </span>
          <span class="car">▾</span>
        </button>
        <div class="tb-menu" id="tbm" hidden>
          <div class="tb-menu-h">
            <div class="tb-menu-user">${esc(me.nome)}</div>
            <div class="tb-menu-email">${esc(me.email)}</div>
            <div class="tb-menu-meta">
              <span class="badge ok">Cargo: ${esc(me.cargo)}</span>
              <span class="badge warn">Perfil: ${esc(me.perfil)}</span>
            </div>
            <div class="tb-menu-perms">${me.permissoes.length} permissões ativas</div>
          </div>
          <a href="#" onclick="A.checkUpdates();return false" class="tb-menu-item">⟳ Verificar Atualizações</a>
          <a href="#" onclick="logout();return false" class="tb-menu-logout">⏻ Encerrar Sessão</a>
        </div>
      </div>
    </header>
    <div class="shell ${collapsed ? 'collapsed' : ''}" id="shell">
      <aside class="side ${collapsed ? 'collapsed' : ''}" id="side">
        <div class="side-h" onclick="if(document.getElementById('side')?.classList.contains('collapsed'))A.toggleSidebar()" title="${esc(cat.label)}">
          <span class="side-h-icon">${cat.icon}</span>
          <div class="side-h-info">
            <b>${esc(cat.label)}</b>
            <span class="cat-kw-badge">${esc(cat.kw)}</span>
          </div>
          <span class="side-h-kw-mini" aria-hidden="true">${esc(cat.kw)}</span>
        </div>
        <div class="side-nav-scroll">
          ${cat.groups.map((g) => `
            <div class="side-g">
              <div class="side-t">${esc(g.title)}</div>
              ${g.items.map((it) => `
                <a href="#/${cat.id}/${it.id}" class="${it.id === item.id ? 'active' : ''}">
                  <i class="item-ic">${it.icon}</i>
                  <span class="item-label">${esc(it.label)}</span>
                  <span class="item-kw">${esc(it.kw)}</span>
                  <span class="item-kw-mini">${esc(it.kw)}</span>
                  <div class="item-tip-popover">
                    <b>${esc(it.label)}</b> <span class="tip-tag">${esc(it.kw)}</span>
                  </div>
                </a>
              `).join('')}
            </div>
          `).join('')}
        </div>
        <div class="side-foot">
          <button type="button" class="side-toggle-btn" onclick="A.toggleSidebar()" title="${collapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}">
            <span class="toggle-ic">${collapsed ? '→' : '←'}</span>
            <span class="toggle-lbl">${collapsed ? 'Expandir' : 'Recolher'}</span>
          </button>
        </div>
      </aside>
      <main class="mainc">
        <div class="crumb">
          <a href="#/${cat.id}/${firstItem(cat).id}">${esc(cat.label)}</a>
          <i>/</i>
          <span class="crumb-cur">${esc(item.label)}</span>
        </div>
        <div id="page"></div>
      </main>
    </div>`;
}

A.toggleSidebar = () => {
  const side = document.getElementById('side');
  const shell = document.getElementById('shell');
  if (!side || !shell) return;
  const isCol = side.classList.toggle('collapsed');
  shell.classList.toggle('collapsed', isCol);
  localStorage.setItem('side_collapsed', String(isCol));
  const btn = side.querySelector('.side-toggle-btn');
  if (btn) {
    btn.querySelector('.toggle-ic').textContent = isCol ? '⇥' : '⇤';
    btn.querySelector('.toggle-lbl').textContent = isCol ? 'Expandir' : 'Recolher Barra';
    btn.title = isCol ? 'Expandir barra lateral' : 'Recolher barra lateral';
  }
};

A.userMenu = (e) => {
  e.stopPropagation();
  const m = document.getElementById('tbm');
  if (!m) return;
  m.hidden = !m.hidden;
  if (!m.hidden) {
    setTimeout(() => {
      document.addEventListener('click', () => { m.hidden = true; }, { once: true });
    });
  }
};

A.checkUpdates = async () => {
  try {
    const info = await api('/desktop/info');
    if (!info.desktop) {
      toast('Modo Web: o sistema de atualização automática opera no aplicativo Desktop (.EXE)');
      return;
    }
    toast('Verificando se há atualizações disponíveis...');
    await api('/desktop/check-updates', { method: 'POST' });
  } catch (err) {
    toast(err.message, true);
  }
};

async function route() {
  if (!me) return;
  const nav = visibleNav();
  if (!nav.length) {
    toast('Nenhum módulo disponível para seu perfil de acesso', true);
    return;
  }
  const [cid, iid] = location.hash.replace(/^#\/?/, '').split('/');
  // Procura categoria exata pelo id
  let cat = nav.find((c) => c.id === cid);
  // Se não encontrou, busca se o primeiro parâmetro é o ID de algum item em qualquer categoria (compatibilidade com links antigos)
  if (!cat) cat = nav.find((c) => c.groups.some((g) => g.items.some((i) => i.id === cid)));
  if (!cat) cat = nav[0];

  let item = cat.groups.flatMap((g) => g.items).find((i) => i.id === (iid || cid));
  if (!item) item = firstItem(cat);

  const finalHash = `#/${cat.id}/${item.id}`;
  if (location.hash !== finalHash) {
    history.replaceState(null, '', finalHash);
  }

  renderShell(cat, item);
  try {
    await item.page(document.getElementById('page'));
  } catch (e) {
    toast(e.message, true);
  }
}
window.addEventListener('hashchange', route);

async function boot() {
  if (!token) return renderLogin();
  try {
    me = await api('/auth/me');
  } catch {
    return renderLogin();
  }
  route();
}

// ---------- dashboard ----------
async function pDashboard(el, opts = {}) {
  const d = await api('/dashboard');
  const stat = (n, l, sub) => `
    <div class="stat">
      <div class="n">${n ?? '—'}</div>
      <div class="l">${l}</div>
      ${sub ? `<div class="sub-muted">${sub}</div>` : ''}
    </div>`;

  const ini = me.nome.split(' ')[0];
  let h = `
    <div class="page-head dash-head">
      <div>
        <div class="dash-welcome">
          <span class="live-pill"><span class="dot-pulse"></span> Sistema Online</span>
          <span class="muted-tag">Ciclo Ativo • ${new Date().toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</span>
        </div>
        <h1>Painel Executivo & Métricas Estratégicas</h1>
        <p class="muted">Bem-vindo(a), <b>${esc(ini)}</b>. Acompanhe abaixo o resumo operacional em tempo real da equipe.</p>
      </div>
      <div class="dash-actions">
        ${can('onevone.criar', 'onevone.gerenciar') ? `<a href="#/reunioes/novo" class="btn sm">＋ Agendar 1v1</a>` : ''}
        ${can('avaliacoes.realizar', 'avaliacoes.gerenciar') ? `<a href="#/desempenho/nova" class="btn sm">★ Nova Avaliação</a>` : ''}
        ${can('wiki.acessar') ? `<a href="#/wiki/artigos" class="btn sm sec">❏ Acessar Wiki</a>` : ''}
      </div>
    </div>`;

  if (d.usuarios) {
    h += `
      <div class="dash-section">
        <div class="sec-title">
          <h2>Composição da Equipe & Força de Trabalho</h2>
          <span class="muted">Estrutura organizacional de colaboradores cadastrados</span>
        </div>
        <div class="grid">
          ${stat(d.usuarios.total, 'Efetivo Total Ativo', 'Colaboradores com acesso regular')}
          ${stat(d.usuarios.gestores, 'Gestão Estratégica', 'Nível de liderança e diretoria')}
          ${stat(d.usuarios.lideres, 'Liderança de Equipe', 'Líderes de operação e 1v1')}
          ${stat(d.usuarios.operadores, 'Nível Operacional', 'Operadores nos níveis 1, 2, 3 e 4')}
        </div>
      </div>`;
  }

  if (d.avaliacoes) {
    h += `
      <div class="dash-section">
        <div class="sec-title">
          <h2>Avaliações Regimentais de Desempenho</h2>
          <span class="muted">Métricas consolidadas com base nos 5 critérios regimentais (escala de 1 a 5 estrelas)</span>
        </div>
        <div class="grid">
          ${stat(d.avaliacoes.realizadas, 'Avaliações Concluídas', 'Histórico de notas e médias registradas')}
          ${d.avaliacoes.pendentes !== null ? stat(d.avaliacoes.pendentes, 'Pendentes no Mês Vigente', 'Operadores ativos aguardando avaliação no ciclo') : ''}
        </div>
      </div>`;
  }

  if (d.onevone) {
    h += `
      <div class="dash-section">
        <div class="sec-title">
          <h2>Reuniões Individuais (1v1)</h2>
          <span class="muted">Alinhamentos contínuos de feedback entre liderança e operadores</span>
        </div>
        <div class="grid">
          ${stat(d.onevone.realizados, 'Sessões 1v1 Realizadas', 'Reuniões concluídas com plano de ação arquivado')}
          ${stat(d.onevone.pendentes, 'Sessões 1v1 Agendadas', 'Reuniões programadas no calendário')}
        </div>
      </div>`;
  }

  if (!d.usuarios && !d.avaliacoes && !d.onevone) {
    h += `<div class="card muted">Nenhum indicador liberado para o seu perfil de acesso.</div>`;
  }

  el.innerHTML = h;
}

// ---------- equipe ----------
async function pEquipe(el, opts = {}) {
  const manage = can('usuarios.gerenciar');
  const [cargos, perfis] = await Promise.all([api('/cargos'), manage ? api('/perfis') : []]);
  A.cargos = cargos; A.perfis = perfis;

  el.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Quadro de Membros da Equipe</h1>
        <p class="muted">Gestão centralizada de colaboradores, cargos organizacionais e perfis de segurança.</p>
      </div>
      ${manage ? '<button class="btn right" onclick="A.userForm()">＋ Cadastrar Colaborador</button>' : ''}
    </div>
    <div class="info-tip">
      <span class="tip-dot">ℹ</span>
      <span><b>Segurança RBAC:</b> Os cargos hierárquicos definem a estrutura da equipe. As permissões de acesso ao sistema são governadas pelo <b>Perfil de Acesso</b>.</span>
    </div>
    <div class="filters">
      <input id="fq" placeholder="Buscar colaborador por nome ou e-mail corporativo...">
      <select id="fc">
        <option value="">Todos os Cargos Organizacionais</option>
        ${cargos.map((c) => `<option value="${c.id}">${esc(c.nome)}</option>`).join('')}
      </select>
      <select id="fs">
        <option value="">Todos os Status Operacionais</option>
        <option value="true">Apenas Contas Ativas</option>
        <option value="false">Apenas Contas Inativas</option>
      </select>
    </div>
    <div class="card table-wrap" id="ut"></div>`;

  const load = guard(async () => {
    const p = new URLSearchParams({ q: fq.value, cargo_id: fc.value, ativo: fs.value });
    for (const [k, v] of [...p]) if (!v) p.delete(k);
    A.users = await api('/usuarios?' + p);
    document.getElementById('ut').innerHTML = `<table>
      <thead>
        <tr>
          <th>Colaborador</th>
          <th>E-mail Corporativo</th>
          <th>Cargo Organizacional</th>
          ${manage ? '<th>Perfil de Acesso</th>' : ''}
          <th>Status</th>
          <th>Data de Ingresso</th>
          ${manage ? '<th style="text-align:right">Ações</th>' : ''}
        </tr>
      </thead>
      <tbody>
        ${A.users.map((u) => `
          <tr>
            <td>
              <div class="user-row-name">
                <span class="user-mini-av">${esc(u.nome.slice(0, 2).toUpperCase())}</span>
                <b>${esc(u.nome)}</b>
              </div>
            </td>
            <td><span class="mono-txt">${esc(u.email)}</span></td>
            <td><span class="badge ${u.cargo.toLowerCase().includes('gestor') ? 'warn' : u.cargo.toLowerCase().includes('líder') ? 'ok' : ''}">${esc(u.cargo)}</span></td>
            ${manage ? `<td><span class="badge" style="border-color:rgba(34,211,238,.4);color:#67e8f9">${esc(u.perfil)}</span></td>` : ''}
            <td><span class="badge ${u.ativo ? 'ok' : 'off'}">${u.ativo ? '● Ativo' : '○ Inativo'}</span></td>
            <td>${fmtDate(u.data_cadastro)}</td>
            ${manage ? `
              <td class="actions" style="justify-content:flex-end">
                <button class="btn sm sec" onclick="A.userForm(${u.id})">Editar</button>
                <button class="btn sm sec" onclick="A.toggleUser(${u.id},${!u.ativo})">${u.ativo ? 'Desativar' : 'Reativar'}</button>
              </td>` : ''}
          </tr>
        `).join('') || '<tr><td colspan="7" class="muted" style="text-align:center;padding:2rem">Nenhum colaborador encontrado com os filtros selecionados.</td></tr>'}
      </tbody>
    </table>`;
  });

  let t; fq.oninput = () => { clearTimeout(t); t = setTimeout(load, 250); };
  fc.onchange = load; fs.onchange = load;
  await load();

  if (opts.abrirForm && manage) {
    A.userForm();
  }
}

A.toggleUser = guard(async (id, ativo) => {
  await api(`/usuarios/${id}/status`, { method: 'PATCH', body: { ativo } });
  toast(ativo ? 'Colaborador ativado com sucesso' : 'Colaborador desativado do sistema');
  route();
});

A.userForm = (id) => {
  const u = id ? A.users.find((x) => x.id === id) : { ativo: true };
  const opt = (list, sel) => list.map((o) => `<option value="${o.id}" ${o.id === sel ? 'selected' : ''}>${esc(o.nome)}</option>`).join('');
  modal(id ? 'Editar Dados do Colaborador' : 'Cadastrar Novo Colaborador', `
    <div class="form-grid">
      <div class="full"><p class="muted" style="margin-top:0">Preencha os dados de identificação corporativa e selecione o cargo e o perfil de acesso independente.</p></div>
      <div><label>Nome Completo</label><input name="nome" placeholder="Ex: Roberto Silva" required value="${esc(u.nome || '')}"></div>
      <div><label>E-mail Corporativo</label><input name="email" type="email" placeholder="nome@empresa.com" required value="${esc(u.email || '')}"></div>
      <div><label>Senha de Acesso ${id ? '(deixe vazio para não alterar)' : ''}</label><input name="senha" type="password" minlength="6" placeholder="Mínimo 6 caracteres" ${id ? '' : 'required'}></div>
      <div><label>Status da Conta</label><select name="ativo"><option value="true" ${u.ativo ? 'selected' : ''}>Ativo</option><option value="false" ${!u.ativo ? 'selected' : ''}>Inativo</option></select></div>
      <div><label>Cargo Hierárquico (Estrutura)</label><select name="cargo_id">${opt(A.cargos, u.cargo_id)}</select></div>
      <div><label>Perfil de Acesso (Permissões de Sistema)</label><select name="perfil_id">${opt(A.perfis, u.perfil_id)}</select></div>
    </div>`,
  async (f) => {
    f.ativo = f.ativo === 'true';
    await api(id ? `/usuarios/${id}` : '/usuarios', { method: id ? 'PUT' : 'POST', body: f });
    closeModal();
    toast('Colaborador salvo com sucesso');
    route();
  });
};

// ---------- perfis e permissões ----------
async function pPerfis(el, opts = {}) {
  const [perfis, perms] = await Promise.all([api('/perfis'), api('/permissoes')]);
  const selId = A.selPerfil && perfis.find((p) => p.id === A.selPerfil) ? A.selPerfil : perfis[0].id;
  A.selPerfil = selId; A.perfisList = perfis;
  const sel = perfis.find((p) => p.id === selId);
  const editable = can('permissoes.gerenciar') && !sel.sistema;
  const mods = [...new Set(perms.map((p) => p.modulo))];

  el.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Políticas de Acesso & Perfis de Permissões</h1>
        <p class="muted">Gerenciamento de segurança baseado no modelo RBAC (Usuário → Perfil → Permissões).</p>
      </div>
      ${can('perfis.gerenciar') ? '<button class="btn right" onclick="A.perfilForm()">＋ Criar Novo Perfil</button>' : ''}
    </div>
    <div class="info-tip">
      <span class="tip-dot">ℹ</span>
      <span><b>Perfis & Permissões:</b> Cada perfil agrupa permissões modulares independentes do cargo ocupado pelo colaborador.</span>
    </div>
    <div class="two-col">
      <div>
        <div class="side-t" style="margin-bottom:.5rem">PERFIS CADASTRADOS</div>
        ${perfis.map((p) => `
          <div class="list-item ${p.id === selId ? 'sel' : ''}" onclick="A.selectPerfil(${p.id})">
            <b>${esc(p.nome)}</b>
            <br>
            <span class="muted">${p.total_usuarios} colaborador(es) vinculado(s)${p.sistema ? ' · protegido' : ''}</span>
          </div>
        `).join('')}
      </div>
      <div class="card">
        <div class="page-head" style="margin-bottom:1rem">
          <div>
            <h2 style="margin:0">${esc(sel.nome)}</h2>
            <span class="muted">${esc(sel.descricao || 'Sem descrição informada.')}</span>
          </div>
          <span class="right actions">
            ${can('perfis.gerenciar') ? `
              <button class="btn sm sec" onclick="A.perfilForm(${sel.id})">Editar Nome/Descrição</button>
              ${sel.sistema ? '' : `<button class="btn sm danger" onclick="A.delPerfil(${sel.id})">Excluir Perfil</button>`}
            ` : ''}
          </span>
        </div>
        ${sel.sistema ? '<p class="muted info-callout">🛡️ As permissões do perfil Administrador são fixas para garantir que o sistema sempre mantenha acesso de gestão.</p>' : ''}
        <div id="permbox">
          ${mods.map((m) => `
            <div class="perm-mod">
              <h3>Módulo: ${esc(m)}</h3>
              <div class="perm-grid">
                ${perms.filter((p) => p.modulo === m).map((p) => `
                  <label class="check">
                    <input type="checkbox" value="${esc(p.codigo)}" ${sel.permissoes.includes(p.codigo) ? 'checked' : ''} ${editable ? '' : 'disabled'}>
                    <span>${esc(p.descricao)} <small class="mono-code">${esc(p.codigo)}</small></span>
                  </label>
                `).join('')}
              </div>
            </div>
          `).join('')}
        </div>
        ${editable ? '<button class="btn" onclick="A.savePerms()" style="margin-top:1rem">💾 Salvar Permissões do Perfil</button>' : ''}
      </div>
    </div>`;

  if (opts.abrirForm && can('perfis.gerenciar')) {
    A.perfilForm();
  }
}

A.selectPerfil = (id) => { A.selPerfil = id; route(); };
A.savePerms = guard(async () => {
  const codes = [...document.querySelectorAll('#permbox input:checked')].map((i) => i.value);
  await api(`/perfis/${A.selPerfil}/permissoes`, { method: 'PUT', body: { permissoes: codes } });
  toast('Permissões do perfil atualizadas com sucesso');
  route();
});

A.perfilForm = (id) => {
  const p = id ? A.perfisList.find((x) => x.id === id) : {};
  modal(id ? 'Editar Dados do Perfil' : 'Criar Novo Perfil de Acesso', `
    <label>Nome do Perfil</label>
    <input name="nome" placeholder="Ex: Supervisor de Campo" required value="${esc(p.nome || '')}">
    <label>Descrição e Finalidade</label>
    <input name="descricao" placeholder="Ex: Acesso para visualização de equipe e condução de 1v1" value="${esc(p.descricao || '')}">`,
    async (f) => {
      const r = await api(id ? `/perfis/${id}` : '/perfis', { method: id ? 'PUT' : 'POST', body: f });
      if (!id) A.selPerfil = r.id;
      closeModal();
      toast('Perfil salvo com sucesso');
      route();
    });
};

A.delPerfil = guard(async (id) => {
  if (!confirm('Deseja realmente excluir este perfil? Esta ação não pode ser desfeita.')) return;
  await api(`/perfis/${id}`, { method: 'DELETE' });
  A.selPerfil = null;
  toast('Perfil excluído com sucesso');
  route();
});

// ---------- cargos ----------
async function pCargos(el) {
  const cargos = await api('/cargos'); A.cargosList = cargos;
  const cat = { gestor: 'Gestor (Direção Estratégica)', lider: 'Líder (Liderança Direta)', operador: 'Operador (Execução)' };

  el.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Estrutura Hierárquica de Cargos</h1>
        <p class="muted">Definição dos níveis hierárquicos: Gestor, Líder e Operadores (níveis 1 a 4).</p>
      </div>
      <button class="btn right" onclick="A.cargoForm()">＋ Novo Cargo</button>
    </div>
    <div class="info-tip">
      <span class="tip-dot">✦</span>
      <span><b>Hierarquia Funcional:</b> Os cargos (Gestor, Líder, Operador 1-4) definem a posição funcional. O acesso a módulos é configurado nos Perfis.</span>
    </div>
    <div class="card table-wrap">
      <table>
        <thead>
          <tr>
            <th>Cargo</th>
            <th>Categoria Funcional</th>
            <th>Ordem de Exibição</th>
            <th>Colaboradores Ativos</th>
            <th style="text-align:right">Ações</th>
          </tr>
        </thead>
        <tbody>
          ${cargos.map((c) => `
            <tr>
              <td><b>${esc(c.nome)}</b></td>
              <td><span class="badge ${c.categoria === 'gestor' ? 'warn' : c.categoria === 'lider' ? 'ok' : ''}">${esc(cat[c.categoria] || c.categoria)}</span></td>
              <td>${c.ordem}</td>
              <td>${c.total_usuarios} colaborador(es)</td>
              <td class="actions" style="justify-content:flex-end">
                <button class="btn sm sec" onclick="A.cargoForm(${c.id})">Editar</button>
                <button class="btn sm danger" onclick="A.delCargo(${c.id})">Excluir</button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>`;
}

A.cargoForm = (id) => {
  const c = id ? A.cargosList.find((x) => x.id === id) : { categoria: 'operador', ordem: 99 };
  modal(id ? 'Editar Cargo Organizacional' : 'Novo Cargo Organizacional', `
    <label>Nome do Cargo</label>
    <input name="nome" placeholder="Ex: Operador 5" required value="${esc(c.nome || '')}">
    <label>Categoria Estrutural</label>
    <select name="categoria">
      ${['gestor', 'lider', 'operador'].map((k) => `<option value="${k}" ${c.categoria === k ? 'selected' : ''}>${k === 'gestor' ? 'Gestor' : k === 'lider' ? 'Líder' : 'Operador'}</option>`).join('')}
    </select>
    <label>Ordem de Hierarquia (Classificação)</label>
    <input name="ordem" type="number" value="${c.ordem}">`,
  async (f) => {
    await api(id ? `/cargos/${id}` : '/cargos', { method: id ? 'PUT' : 'POST', body: f });
    closeModal();
    toast('Cargo salvo com sucesso');
    route();
  });
};

A.delCargo = guard(async (id) => {
  if (!confirm('Deseja excluir este cargo organizacional?')) return;
  await api(`/cargos/${id}`, { method: 'DELETE' });
  toast('Cargo excluído com sucesso');
  route();
});

// ---------- wiki ----------
async function pWiki(el, opts = {}) {
  el.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Base de Conhecimento & Procedimentos (Wiki)</h1>
        <p class="muted">Documentação centralizada, manuais de operação e orientações da equipe.</p>
      </div>
      ${can('wiki.criar') ? '<button class="btn right" onclick="A.artigoForm()">＋ Publicar Artigo</button>' : ''}
    </div>
    <div class="filters">
      <input id="wq" placeholder="Buscar artigos por título, conteúdo ou palavra-chave...">
    </div>
    <div id="wl"></div>`;

  const load = guard(async () => {
    let url = '/wiki?q=' + encodeURIComponent(wq.value);
    const list = await api(url);
    const filtered = opts.status ? list.filter((a) => a.status === opts.status) : list;

    document.getElementById('wl').innerHTML = filtered.map((a) => `
      <div class="card wiki-card">
        <div class="page-head" style="margin:0 0 .5rem">
          <div style="cursor:pointer" onclick="A.verArtigo(${a.id})">
            <h2 style="margin:0;display:inline-block">${esc(a.titulo)}</h2>
            ${a.status === 'rascunho' ? '<span class="badge warn" style="margin-left:.5rem">✎ Rascunho</span>' : '<span class="badge ok" style="margin-left:.5rem">✓ Publicado</span>'}
          </div>
          <span class="right actions">
            <button class="btn sm sec" onclick="A.verArtigo(${a.id})">Visualizar</button>
            ${can('wiki.editar') ? `<button class="btn sm sec" onclick="A.artigoForm(${a.id})">Editar</button>` : ''}
            ${can('wiki.excluir') ? `<button class="btn sm danger" onclick="A.delArtigo(${a.id})">Excluir</button>` : ''}
          </span>
        </div>
        <p class="muted" style="margin:.4rem 0">${esc(a.resumo)}…</p>
        <div class="meta-row">
          <span>Autor: <b>${esc(a.autor)}</b></span>
          <span>•</span>
          <span>Atualizado em ${fmtDT(a.atualizado_em)}</span>
        </div>
      </div>
    `).join('') || '<div class="card muted" style="text-align:center;padding:2rem">Nenhum artigo encontrado para a busca especificada.</div>';
  });

  let t; wq.oninput = () => { clearTimeout(t); t = setTimeout(load, 250); };
  await load();

  if (opts.abrirForm && can('wiki.criar')) {
    A.artigoForm();
  }
}

A.verArtigo = guard(async (id) => {
  const a = await api('/wiki/' + id);
  modal(a.titulo, `
    <div class="wiki-view-meta">
      <span>Autor: <b>${esc(a.autor)}</b></span> •
      <span>Status: <span class="badge ${a.status === 'publicado' ? 'ok' : 'warn'}">${esc(a.status)}</span></span> •
      <span>Última atualização: ${fmtDT(a.atualizado_em)}</span>
    </div>
    <div class="article-body" style="margin-top:1.25rem;border-top:1px solid var(--border);padding-top:1rem">${esc(a.conteudo)}</div>`,
  null);
});

A.artigoForm = guard(async (id) => {
  const a = id ? await api('/wiki/' + id) : { status: 'publicado' };
  modal(id ? 'Editar Artigo da Wiki' : 'Novo Artigo da Wiki', `
    <label>Título do Artigo</label>
    <input name="titulo" placeholder="Ex: Procedimento Operacional Padrão - Turno Noturno" required value="${esc(a.titulo || '')}">
    <label>Conteúdo e Instruções</label>
    <textarea name="conteudo" placeholder="Descreva os processos e diretrizes..." required style="min-height:220px">${esc(a.conteudo || '')}</textarea>
    <label>Status de Publicação</label>
    <select name="status">
      <option value="publicado" ${a.status === 'publicado' ? 'selected' : ''}>Publicado (Visível para todos com acesso)</option>
      <option value="rascunho" ${a.status === 'rascunho' ? 'selected' : ''}>Rascunho (Visível apenas para editores)</option>
    </select>`,
  async (f) => {
    await api(id ? `/wiki/${id}` : '/wiki', { method: id ? 'PUT' : 'POST', body: f });
    closeModal();
    toast('Artigo da Wiki salvo com sucesso');
    route();
  });
});

A.delArtigo = guard(async (id) => {
  if (!confirm('Deseja excluir permanentemente este artigo da Wiki?')) return;
  await api(`/wiki/${id}`, { method: 'DELETE' });
  toast('Artigo excluído com sucesso');
  route();
});

// ---------- 1v1 ----------
async function pOneVone(el, opts = {}) {
  const write = can('onevone.gerenciar', 'onevone.criar');
  A.ovOpc = write ? await api('/onevones/opcoes') : null;

  el.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Reuniões Individuais (1v1)</h1>
        <p class="muted">Ciclos contínuos de alinhamento, desenvolvimento e feedback entre líder e operador.</p>
      </div>
      ${write ? '<button class="btn right" onclick="A.ovForm()">＋ Agendar Reunião 1v1</button>' : ''}
    </div>
    <div class="filters">
      <input id="oq" placeholder="Buscar por assunto, pauta ou nome do operador...">
      ${write ? `
        <select id="oo">
          <option value="">Todos os Operadores</option>
          ${A.ovOpc.operadores.map((o) => `<option value="${o.id}">${esc(o.nome)} (${esc(o.cargo)})</option>`).join('')}
        </select>` : '<input id="oo" type="hidden">'}
      <select id="os">
        <option value="">Todos os Status</option>
        <option value="Agendado" ${opts.status === 'Agendado' ? 'selected' : ''}>Agendado (Pendente)</option>
        <option value="Realizado" ${opts.status === 'Realizado' ? 'selected' : ''}>Realizado (Concluído)</option>
        <option value="Cancelado" ${opts.status === 'Cancelado' ? 'selected' : ''}>Cancelado</option>
      </select>
    </div>
    <div class="card table-wrap" id="ot"></div>`;

  const load = guard(async () => {
    const p = new URLSearchParams({ q: oq.value, operador_id: oo.value, status: os.value });
    for (const [k, v] of [...p]) if (!v) p.delete(k);
    A.ovs = await api('/onevones?' + p);
    const cls = { Agendado: 'warn', Realizado: 'ok', Cancelado: 'off' };

    document.getElementById('ot').innerHTML = `<table>
      <thead>
        <tr>
          <th>Data da Reunião</th>
          <th>Líder Responsável</th>
          <th>Operador</th>
          <th>Assunto / Pauta</th>
          <th>Status</th>
          <th style="text-align:right">Ações</th>
        </tr>
      </thead>
      <tbody>
        ${A.ovs.map((o) => {
          const mine = can('onevone.gerenciar') || (can('onevone.criar') && o.lider_id === me.id);
          return `
            <tr>
              <td><b>${fmtDate(o.data)}</b></td>
              <td>${esc(o.lider_nome)}</td>
              <td><b>${esc(o.operador_nome)}</b></td>
              <td>${esc(o.assunto)}</td>
              <td><span class="badge ${cls[o.status]}">${o.status === 'Agendado' ? '◷ Agendado' : o.status === 'Realizado' ? '✓ Realizado' : '✕ Cancelado'}</span></td>
              <td class="actions" style="justify-content:flex-end">
                <button class="btn sm sec" onclick="A.ovView(${o.id})">Visualizar Ata</button>
                ${mine ? `
                  <button class="btn sm sec" onclick="A.ovForm(${o.id})">Editar</button>
                  <button class="btn sm danger" onclick="A.delOv(${o.id})">Excluir</button>
                ` : ''}
              </td>
            </tr>`;
        }).join('') || '<tr><td colspan="6" class="muted" style="text-align:center;padding:2rem">Nenhum registro de 1v1 encontrado.</td></tr>'}
      </tbody>
    </table>`;
  });

  let t; oq.oninput = () => { clearTimeout(t); t = setTimeout(load, 250); };
  oo.onchange = load; os.onchange = load;
  await load();

  if (opts.abrirForm && write) {
    A.ovForm();
  }
}

A.ovView = (id) => {
  const o = A.ovs.find((x) => x.id === id);
  modal('Ata de Alinhamento 1v1 — ' + o.assunto, `
    <div class="ov-meta-box">
      <div>
        <b>Líder:</b> ${esc(o.lider_nome)} &nbsp;·&nbsp; <b>Operador:</b> ${esc(o.operador_nome)}<br>
        <span class="muted">Data: ${fmtDate(o.data)} &nbsp;·&nbsp; Status:</span> <span class="badge ${o.status === 'Realizado' ? 'ok' : 'warn'}">${o.status}</span>
      </div>
    </div>
    <div class="ov-detail-block">
      <h3>🌟 Pontos Positivos & Reconhecimentos</h3>
      <div class="article-body">${esc(o.pontos_positivos) || '<span class="muted">— Nenhum ponto registrado</span>'}</div>
    </div>
    <div class="ov-detail-block">
      <h3>🎯 Oportunidades de Evolução & Pontos a Melhorar</h3>
      <div class="article-body">${esc(o.pontos_melhorar) || '<span class="muted">— Nenhum ponto registrado</span>'}</div>
    </div>
    <div class="ov-detail-block">
      <h3>📝 Observações Gerais & Plano de Ação</h3>
      <div class="article-body">${esc(o.observacoes) || '<span class="muted">— Nenhuma observação registrada</span>'}</div>
    </div>`,
  null);
};

A.ovForm = (id) => {
  const o = id ? A.ovs.find((x) => x.id === id) : { status: 'Agendado', data: new Date().toISOString().slice(0, 10) };
  const opc = A.ovOpc;
  const sel = (list, v) => list.map((p) => `<option value="${p.id}" ${p.id === v ? 'selected' : ''}>${esc(p.nome)} (${esc(p.cargo)})</option>`).join('');

  modal(id ? 'Editar Registro de 1v1' : 'Agendar Nova Reunião 1v1', `
    <div class="form-grid">
      ${can('onevone.gerenciar') ? `
        <div><label>Líder Responsável</label><select name="lider_id">${sel(opc.lideres, o.lider_id || opc.eu)}</select></div>
      ` : `
        <div><label>Líder Responsável</label><input value="${esc(me.nome)} (${esc(me.cargo)})" disabled></div>
      `}
      <div><label>Operador Participante</label><select name="operador_id" required>${sel(opc.operadores, o.operador_id)}</select></div>
      <div><label>Data do Alinhamento</label><input name="data" type="date" required value="${esc(String(o.data).slice(0, 10))}"></div>
      <div><label>Status do 1v1</label><select name="status">${['Agendado', 'Realizado', 'Cancelado'].map((s) => `<option ${o.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
      <div class="full"><label>Assunto Principal / Pauta</label><input name="assunto" placeholder="Ex: Alinhamento de Metas e Produtividade" required value="${esc(o.assunto || '')}"></div>
      <div class="full"><label>Pontos Positivos Identificados</label><textarea name="pontos_positivos" placeholder="Destaques de postura, entregas e cooperação...">${esc(o.pontos_positivos || '')}</textarea></div>
      <div class="full"><label>Pontos a Desenvolver / Oportunidades de Melhoria</label><textarea name="pontos_melhorar" placeholder="Pontos que requerem maior atenção ou treinamento...">${esc(o.pontos_melhorar || '')}</textarea></div>
      <div class="full"><label>Observações Gerais / Acordos e Metas</label><textarea name="observacoes" placeholder="Combinados para o próximo ciclo...">${esc(o.observacoes || '')}</textarea></div>
    </div>`,
  async (f) => {
    await api(id ? `/onevones/${id}` : '/onevones', { method: id ? 'PUT' : 'POST', body: f });
    closeModal();
    toast('Reunião 1v1 salva com sucesso');
    route();
  });
};

A.delOv = guard(async (id) => {
  if (!confirm('Deseja excluir esta reunião 1v1?')) return;
  await api(`/onevones/${id}`, { method: 'DELETE' });
  toast('Registro de 1v1 excluído com sucesso');
  route();
});

// ---------- avaliações ----------
const notasHTML = (notas) => notas.map((n) => `
  <div class="stars-row">
    <span class="nm">${esc(n.criterio)}</span>
    ${starsRO(n.nota)}
    <span class="val">${nota(n.nota)}</span>
  </div>`).join('');

async function pAvaliacoes(el, opts = {}) {
  const write = can('avaliacoes.gerenciar', 'avaliacoes.realizar');
  const list = await api('/avaliacoes'); A.avs = list;

  el.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Quadro de Avaliações Regimentais</h1>
        <p class="muted">Avaliação oficial de desempenho nos 5 critérios regimentais (notas de 1,0 a 5,0 estrelas).</p>
      </div>
      ${write ? '<button class="btn right" onclick="A.avForm()">★ Realizar Nova Avaliação</button>' : ''}
    </div>
    <div class="info-tip">
      <span class="tip-dot">★</span>
      <span><b>Ciclo Regimental:</b> Critérios avaliados de 1 a 5 estrelas (intervalos de 0,5). A média ponderada é calculada automaticamente.</span>
    </div>
    <div class="grid-cards">
      ${list.map((a) => `
        <div class="card aval-card">
          <div class="page-head" style="margin-bottom:.5rem">
            <div>
              <h2 style="margin:0">${esc(a.avaliado_nome)}</h2>
              <span class="muted">${fmtDate(a.data)} • Avaliado por <b>${esc(a.avaliador_nome)}</b></span>
            </div>
            ${can('avaliacoes.gerenciar') || (a.avaliador_id === me.id && write) ? `
              <button class="btn sm danger right" onclick="A.delAv(${a.id})">Excluir</button>
            ` : ''}
          </div>
          <div class="aval-crit-box">
            ${notasHTML(a.notas)}
          </div>
          <div class="media-box-tag">
            <span>Média Ponderada:</span>
            <b>${nota(a.media)} / 5,0 ⭐</b>
          </div>
          ${a.comentario ? `<div class="aval-comentario"><span class="comentario-ic">💬</span> <i>"${esc(a.comentario)}"</i></div>` : ''}
        </div>
      `).join('') || '<div class="card muted" style="text-align:center;padding:2rem">Nenhuma avaliação regimental registrada.</div>'}
    </div>`;

  if (opts.abrirForm && write) {
    A.avForm();
  }
}

A.delAv = guard(async (id) => {
  if (!confirm('Deseja excluir esta avaliação regimental?')) return;
  await api(`/avaliacoes/${id}`, { method: 'DELETE' });
  toast('Avaliação excluída com sucesso');
  route();
});

A.avForm = guard(async () => {
  const [pessoas, criterios] = await Promise.all([api('/avaliacoes/pessoas'), api('/avaliacoes/criterios')]);
  A.criterios = criterios; A.notas = {};
  criterios.forEach((c) => (A.notas[c.id] = 3.5));

  modal('Realizar Nova Avaliação Regimental', `
    <div class="form-grid">
      <div class="full">
        <p class="muted" style="margin-top:0">Selecione o colaborador avaliado e atribua as notas em cada critério. Clique na metade esquerda da estrela para meia nota e na direita para nota inteira.</p>
      </div>
      <div>
        <label>Colaborador Avaliado</label>
        <select name="avaliado_id" required>
          ${pessoas.map((p) => `<option value="${p.id}">${esc(p.nome)} (${esc(p.cargo)})</option>`).join('')}
        </select>
      </div>
      <div>
        <label>Data da Avaliação</label>
        <input name="data" type="date" value="${new Date().toISOString().slice(0, 10)}">
      </div>
    </div>
    <div class="crit-section">
      <div class="side-t" style="margin:.8rem 0 .4rem">CRITÉRIOS REGIMENTAIS (NOTAS 1,0 A 5,0)</div>
      <div id="crit" class="crit-container"></div>
      <div class="media-box-calc" id="media"></div>
    </div>
    <label style="margin-top:.8rem">Comentário / Parecer Descritivo de Desempenho</label>
    <textarea name="comentario" placeholder="Descreva os pontos fortes demonstrados e orientações de desenvolvimento..."></textarea>`,
  async (f) => {
    f.notas = A.notas;
    const r = await api('/avaliacoes', { method: 'POST', body: f });
    closeModal();
    toast(`Avaliação concluída com sucesso — Média final: ${nota(r.media)} / 5,0`);
    route();
  });

  A.drawCrit();
});

A.drawCrit = () => {
  document.getElementById('crit').innerHTML = A.criterios.map((c) => `
    <div class="stars-row">
      <span class="nm">${esc(c.nome)}</span>
      ${starsInput(c.id, A.notas[c.id])}
      <span class="val">${nota(A.notas[c.id])}</span>
    </div>`).join('');

  const vals = Object.values(A.notas);
  const med = vals.reduce((a, b) => a + b, 0) / vals.length;
  document.getElementById('media').innerHTML = `
    <span>Média Final Prevista:</span>
    <b>${nota(med)} / 5,0 ⭐</b>`;
};

A.setNota = (key, v) => { A.notas[key] = v; A.drawCrit(); };

// ---------- histórico ----------
async function pHistorico(el) {
  const pessoas = await api('/avaliacoes/pessoas');
  el.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Curva de Evolução & Histórico de Desempenho</h1>
        <p class="muted">Acompanhe a trajetória de pontuação e o desenvolvimento individual ciclo a ciclo.</p>
      </div>
    </div>
    <div class="filters">
      <select id="hp">
        ${pessoas.map((p) => `<option value="${p.id}">${esc(p.nome)} (${esc(p.cargo)})</option>`).join('')}
      </select>
    </div>
    <div id="hb"></div>`;

  const load = guard(async () => {
    const list = await api('/avaliacoes?avaliado_id=' + hp.value);
    const asc = [...list].reverse();
    if (!list.length) {
      document.getElementById('hb').innerHTML = '<div class="card muted" style="text-align:center;padding:2rem">Não há avaliações registradas para este colaborador até o momento.</div>';
      return;
    }
    const avg = list.reduce((s, a) => s + a.media, 0) / list.length;
    const delta = asc.length > 1 ? asc[asc.length - 1].media - asc[0].media : 0;

    document.getElementById('hb').innerHTML = `
      <div class="grid">
        <div class="stat">
          <div class="n">${nota(avg)}</div>
          <div class="l">Média Histórica Geral</div>
          <div class="sub-muted">Baseada em ${list.length} ciclo(s) avaliativo(s)</div>
        </div>
        <div class="stat">
          <div class="n">${list.length}</div>
          <div class="l">Ciclos de Avaliação</div>
          <div class="sub-muted">Total de avaliações arquivadas</div>
        </div>
        <div class="stat">
          <div class="n" style="color:${delta >= 0 ? 'var(--ok)' : 'var(--danger)'}">${delta >= 0 ? '+' : ''}${nota(delta)}</div>
          <div class="l">Evolução de Média</div>
          <div class="sub-muted">Diferença da primeira para a última avaliação</div>
        </div>
      </div>
      <div class="card">
        <div class="page-head" style="margin-bottom:.5rem">
          <h2>Trajetória Gráfica das Notas</h2>
          <span class="muted">Evolução cronológica da pontuação regimental</span>
        </div>
        ${chart(asc)}
      </div>
      <div class="card table-wrap">
        <div class="page-head" style="margin-bottom:.5rem">
          <h2>Tabela Histórica Detalhada</h2>
        </div>
        <table>
          <thead>
            <tr>
              <th>Data do Ciclo</th>
              <th>Avaliador Responsável</th>
              <th>Notas por Critério</th>
              <th>Média Ponderada</th>
            </tr>
          </thead>
          <tbody>
            ${list.map((a) => `
              <tr>
                <td><b>${fmtDate(a.data)}</b></td>
                <td>${esc(a.avaliador_nome)}</td>
                <td>
                  <div class="crit-tag-list">
                    ${a.notas.map((n) => `<span class="crit-mini-tag">${esc(n.criterio)}: <b>${nota(n.nota)}</b></span>`).join(' ')}
                  </div>
                </td>
                <td>
                  <div style="display:flex;align-items:center;gap:.5rem">
                    <b>${nota(a.media)}</b>
                    ${starsRO(a.media)}
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>`;
  });

  hp.onchange = load;
  await load();
}

function chart(pts) {
  const W = 650, H = 220, P = 36;
  const x = (i) => P + (pts.length === 1 ? (W - 2 * P) / 2 : (i * (W - 2 * P)) / (pts.length - 1));
  const y = (v) => H - P - ((v - 1) / 4) * (H - 2 * P);
  const line = pts.map((p, i) => `${x(i)},${y(p.media)}`).join(' ');

  return `
    <div style="overflow-x:auto">
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:750px;min-width:400px;display:block;margin:auto">
        <defs>
          <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#22d3ee" stop-opacity="0.3"/>
            <stop offset="100%" stop-color="#22d3ee" stop-opacity="0"/>
          </linearGradient>
        </defs>
        ${[1, 2, 3, 4, 5].map((v) => `
          <line x1="${P}" x2="${W - P}" y1="${y(v)}" y2="${y(v)}" stroke="#1c1c28" stroke-dasharray="3 3"/>
          <text x="8" y="${y(v) + 4}" font-size="11" fill="#64748b" font-family="monospace">${v}.0</text>
        `).join('')}
        ${pts.length > 1 ? `
          <polygon points="${P},${H - P} ${line} ${W - P},${H - P}" fill="url(#chartGrad)"/>
        ` : ''}
        <polyline points="${line}" fill="none" stroke="url(#lgg)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
        ${pts.map((p, i) => `
          <circle cx="${x(i)}" cy="${y(p.media)}" r="5" fill="#22d3ee" stroke="#050507" stroke-width="2"/>
          <text x="${x(i)}" y="${y(p.media) - 10}" font-size="11" font-weight="700" text-anchor="middle" fill="#22d3ee">${nota(p.media)}</text>
          <text x="${x(i)}" y="${H - 12}" font-size="11" text-anchor="middle" fill="#94a3b8">${fmtDate(p.data).slice(0, 5)}</text>
        `).join('')}
      </svg>
    </div>`;
}

boot();
