const { app, BrowserWindow, Menu, dialog, shell } = require('electron');
const { autoUpdater } = require('electron-updater');
const path = require('path');
const http = require('http');
const fs = require('fs');

// Garante instância única do app desktop
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
  process.exit(0);
}

// Configura diretório de dados persistente no AppData para o PostgreSQL embutido (PGlite)
const userDataPath = app.getPath('userData');
const dbDir = path.join(userDataPath, 'database');
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}
if (!process.env.DATABASE_URL) {
  process.env.PGLITE_DIR = dbDir;
  process.env.DEMO_MODE = 'true';
}

let mainWindow = null;
let server = null;
let serverUrl = null;
let isManualUpdateCheck = false;

// Estado do sistema de atualização para consulta pelo front-end
let updaterState = {
  status: 'idle', // 'idle' | 'checking' | 'available' | 'downloading' | 'downloaded' | 'up-to-date' | 'error'
  version: null,
  percent: 0,
  speed: 0,
  error: null
};

// Configuração do electron-updater
autoUpdater.autoDownload = false; // Permite o usuário confirmar o download
autoUpdater.autoInstallOnAppQuit = true;

// Suporte a servidor de update customizado via variável de ambiente (ex: HTTP local ou CDN corporativa)
if (process.env.UPDATE_SERVER_URL) {
  autoUpdater.setFeedURL({
    provider: 'generic',
    url: process.env.UPDATE_SERVER_URL
  });
  console.log('[AutoUpdater] Feed configurado para:', process.env.UPDATE_SERVER_URL);
}

// Expõe bridge global para que as rotas HTTP do servidor possam interagir com o atualizador
global.desktopUpdater = {
  check: (manual = true) => {
    isManualUpdateCheck = manual;
    updaterState.status = 'checking';
    return autoUpdater.checkForUpdates();
  },
  getState: () => ({ ...updaterState, appVersion: app.getVersion() }),
  download: () => autoUpdater.downloadUpdate(),
  install: () => autoUpdater.quitAndInstall()
};

function setupAutoUpdater() {
  autoUpdater.on('checking-for-update', () => {
    console.log('[AutoUpdater] Verificando se há novas versões...');
    updaterState.status = 'checking';
    updaterState.error = null;
  });

  autoUpdater.on('update-available', (info) => {
    console.log('[AutoUpdater] Nova versão encontrada:', info.version);
    updaterState.status = 'available';
    updaterState.version = info.version;

    dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: 'Atualização Encontrada',
      message: `Uma nova versão (${info.version}) do Gestão de Equipes está disponível!`,
      detail: `Versão instalada: v${app.getVersion()}\nNova versão disponível: v${info.version}\n\nDeseja realizar o download agora em segundo plano?`,
      buttons: ['Baixar Agora', 'Lembrar Mais Tarde'],
      defaultId: 0,
      cancelId: 1
    }).then(({ response }) => {
      if (response === 0) {
        updaterState.status = 'downloading';
        autoUpdater.downloadUpdate();
      }
    });
  });

  autoUpdater.on('update-not-available', (info) => {
    console.log('[AutoUpdater] Sistema já está na versão mais recente:', info?.version || app.getVersion());
    updaterState.status = 'up-to-date';
    if (isManualUpdateCheck) {
      isManualUpdateCheck = false;
      dialog.showMessageBox(mainWindow, {
        type: 'info',
        title: 'Sistema Atualizado',
        message: 'Você já está utilizando a versão mais recente do Gestão de Equipes!',
        detail: `Versão atual: v${app.getVersion()}`
      });
    }
  });

  autoUpdater.on('download-progress', (progressObj) => {
    const pct = Number(progressObj.percent || 0).toFixed(1);
    const speed = ((progressObj.bytesPerSecond || 0) / 1024 / 1024).toFixed(2);
    updaterState.status = 'downloading';
    updaterState.percent = Number(pct);
    updaterState.speed = speed;
    console.log(`[AutoUpdater] Download: ${pct}% @ ${speed} MB/s`);

    if (mainWindow) {
      mainWindow.setProgressBar(progressObj.percent / 100);
    }
  });

  autoUpdater.on('update-downloaded', (info) => {
    console.log('[AutoUpdater] Atualização baixada com sucesso:', info.version);
    updaterState.status = 'downloaded';
    updaterState.version = info.version;
    if (mainWindow) {
      mainWindow.setProgressBar(-1);
    }

    dialog.showMessageBox(mainWindow, {
      type: 'question',
      title: 'Atualização Pronta para Instalação',
      message: `A versão v${info.version} foi baixada com sucesso!`,
      detail: 'Deseja reiniciar a aplicação agora para concluir a atualização automática?\nSe preferir, a atualização será aplicada ao fechar o programa.',
      buttons: ['Reiniciar e Atualizar Agora', 'Instalar ao Fechar'],
      defaultId: 0,
      cancelId: 1
    }).then(({ response }) => {
      if (response === 0) {
        autoUpdater.quitAndInstall(false, true);
      }
    });
  });

  autoUpdater.on('error', (err) => {
    console.warn('[AutoUpdater] Notificação do atualizador:', err.message);
    updaterState.status = 'error';
    updaterState.error = err.message;
    if (mainWindow) {
      mainWindow.setProgressBar(-1);
    }

    if (isManualUpdateCheck) {
      isManualUpdateCheck = false;
      dialog.showMessageBox(mainWindow, {
        type: 'warning',
        title: 'Verificação de Atualização',
        message: 'Não foi possível verificar ou baixar atualizações no momento.',
        detail: 'Verifique se há conexão com a internet ou se o servidor de atualizações está configurado.\n\nDetalhes: ' + err.message
      });
    }
  });
}

function startBackend() {
  return new Promise((resolve, reject) => {
    try {
      const expressApp = require('./server');
      server = http.createServer(expressApp);
      // Escuta na porta 0 para alocação automática sem conflito
      server.listen(0, '127.0.0.1', () => {
        const port = server.address().port;
        serverUrl = `http://127.0.0.1:${port}`;
        console.log(`[Desktop] Servidor interno ativo em ${serverUrl}`);
        resolve(serverUrl);
      });
      server.on('error', (err) => reject(err));
    } catch (err) {
      reject(err);
    }
  });
}

function createMainWindow(url) {
  const iconPath = process.platform === 'win32'
    ? path.join(__dirname, 'build', 'icon.ico')
    : path.join(__dirname, 'build', 'icon.png');

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 840,
    minWidth: 980,
    minHeight: 620,
    title: 'Gestão de Equipes',
    backgroundColor: '#090a10',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      devTools: true
    },
    show: false
  });

  mainWindow.loadURL(url);

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http:') || url.startsWith('https:')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  setupMenu();
}

function setupMenu() {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    {
      label: 'Arquivo',
      submenu: [
        {
          label: 'Recarregar',
          accelerator: 'CmdOrCtrl+R',
          click: () => mainWindow && mainWindow.reload()
        },
        {
          label: 'Forçar Recarregamento',
          accelerator: 'CmdOrCtrl+Shift+R',
          click: () => mainWindow && mainWindow.webContents.reloadIgnoringCache()
        },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit', label: 'Sair' }
      ]
    },
    {
      label: 'Exibir',
      submenu: [
        { role: 'resetZoom', label: 'Zoom Padrão' },
        { role: 'zoomIn', label: 'Aumentar Zoom' },
        { role: 'zoomOut', label: 'Diminuir Zoom' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Alternar Tela Cheia' },
        {
          label: 'Ferramentas de Desenvolvedor',
          accelerator: 'CmdOrCtrl+Shift+I',
          click: () => mainWindow && mainWindow.webContents.toggleDevTools()
        }
      ]
    },
    {
      label: 'Ajuda',
      submenu: [
        {
          label: 'Verificar Atualizações...',
          click: () => {
            isManualUpdateCheck = true;
            autoUpdater.checkForUpdates().catch((err) => {
              dialog.showMessageBox(mainWindow, {
                type: 'warning',
                title: 'Atualizações',
                message: 'Servidor de atualização não configurado ou inacessível.',
                detail: err.message
              });
            });
          }
        },
        { type: 'separator' },
        {
          label: 'Sobre a Gestão de Equipes',
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'Sobre a Gestão de Equipes',
              message: `Gestão de Equipes v${app.getVersion()}`,
              detail: 'Aplicativo Desktop Oficial com Chromium & PostgreSQL embutido (PGlite).\n\n• Sistema de Atualização Automática Integrado\n• Arquitetura RBAC independente\n• Sistema de 1v1\n• Avaliações Regimentais com estrelas\n• Base de Conhecimento Wiki\n\nTodos os direitos reservados.'
            });
          }
        }
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(async () => {
  try {
    setupAutoUpdater();
    const url = await startBackend();
    createMainWindow(url);

    // Checagem silenciosa de atualizações após 5 segundos
    setTimeout(() => {
      autoUpdater.checkForUpdates().catch(() => {});
    }, 5000);
  } catch (err) {
    console.error('Falha ao iniciar aplicação desktop:', err);
    dialog.showErrorBox('Erro de Inicialização', 'Não foi possível inicializar o servidor interno: ' + err.message);
    app.quit();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && serverUrl) {
      createMainWindow(serverUrl);
    }
  });
});

app.on('window-all-closed', () => {
  if (server) {
    server.close();
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
