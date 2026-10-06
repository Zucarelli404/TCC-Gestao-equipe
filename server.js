require('dotenv').config();
const path = require('path');
const express = require('express');

const app = express();
app.use(express.json());

app.use('/api', require('./src/routes/acesso'));
app.use('/api/dashboard', require('./src/routes/dashboard'));
app.use('/api/wiki', require('./src/routes/wiki'));
app.use('/api/onevones', require('./src/routes/onevone'));
app.use('/api/avaliacoes', require('./src/routes/avaliacoes'));

// Informações do aplicativo desktop e acionamento de atualizações
app.get('/api/desktop/info', (req, res) => {
  const pkg = require('./package.json');
  res.json({
    desktop: !!global.desktopUpdater,
    version: pkg.version,
    updateState: global.desktopUpdater ? global.desktopUpdater.getState() : null
  });
});

app.post('/api/desktop/check-updates', async (req, res) => {
  if (!global.desktopUpdater) {
    return res.status(400).json({ erro: 'Verificação disponível apenas no aplicativo Desktop (.EXE)' });
  }
  try {
    await global.desktopUpdater.check(true);
    res.json({ ok: true, mensagem: 'Verificação iniciada com sucesso' });
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

app.use('/api', (req, res) => res.status(404).json({ erro: 'Rota não encontrada' }));

app.use(express.static(path.join(__dirname, 'public')));

// Tratamento de erros (inclui violações de constraints do PostgreSQL)
app.use((err, req, res, next) => {
  if (err.code === '23505') return res.status(409).json({ erro: 'Registro duplicado (valor já existe)' });
  if (err.code === '23503') return res.status(409).json({ erro: 'Referência inválida ou registro em uso' });
  if (err.code === '23514') return res.status(400).json({ erro: 'Valor inválido' });
  console.error(err);
  res.status(500).json({ erro: 'Erro interno do servidor' });
});

const port = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(port, () => console.log(`Gestão de Equipes em http://localhost:${port}`));
}

module.exports = app;
