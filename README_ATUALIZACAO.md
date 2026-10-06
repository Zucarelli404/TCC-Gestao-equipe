# 🔄 Guia do Sistema de Atualização Automática (Auto-Update)

O aplicativo **Gestão de Equipes** possui um sistema completo e nativo de **atualização automática** integrado com Chromium e Windows, utilizando `electron-updater` e o instalador NSIS.

---

## 🚀 Como Funciona

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                            Fluxo de Atualização                             │
└─────────────────────────────────────────────────────────────────────────────┘
  1. Verificação Automática
     ├── Ao abrir o aplicativo (silencioso após 5s)
     ├── Pelo Menu Nativo: Ajuda > "Verificar Atualizações..."
     └── Pelo Menu do Usuário no Topbar: "⟳ Verificar Atualizações"
               │
               ▼
  2. Nova Versão Detectada (v1.0.1 > v1.0.0)
     ├── Exibe diálogo nativo com o número da versão e changelog
     └── Solicita permissão do usuário para download em segundo plano
               │
               ▼
  3. Download com Feedback Visual
     ├── Barra de progresso nativa na Barra de Tarefas do Windows (Taskbar)
     └── Cálculo de taxa de transferência (MB/s) e percentual
               │
               ▼
  4. Conclusão & Instalação
     ├── Notificação de download concluído
     ├── Opção A: "Reiniciar e Atualizar Agora" (fecha e instala)
     └── Opção B: "Instalar ao Fechar" (atualiza silenciosamente ao sair)
```

> **Garantia de Dados:** As atualizações **não** sobrescrevem os dados do banco de dados! O PostgreSQL embutido (PGlite) é armazenado isoladamente em `%APPDATA%\Gestão de Equipes\database`, permanecendo 100% preservado a cada update.

---

## 📦 Como Publicar uma Nova Versão

### Opção 1: GitHub Releases (Recomendado para Produção)

1. **Incremente a versão no `package.json`**:
   ```json
   "version": "1.0.1"
   ```

2. **Configure o seu repositório no `package.json`**:
   ```json
   "build": {
     "publish": [
       {
         "provider": "github",
         "owner": "SEU_USUARIO_OU_ORGANIZACAO",
         "repo": "SEU_REPOSITORIO"
       }
     ]
   }
   ```

3. **Gere o pacote de instalação**:
   ```bash
   npm run dist:installer
   ```
   Isso gerará dentro da pasta `dist/`:
   - `Gestão de Equipes Setup 1.0.1.exe`
   - `latest.yml` (manifesto com hash SHA-512 e tamanho do instalador)
   - `Gestão de Equipes Setup 1.0.1.exe.blockmap` (permite atualizações delta)

4. **Crie a Release no GitHub**:
   - Acesse `https://github.com/SEU_USUARIO/SEU_REPOSITORIO/releases/new`
   - Crie uma tag (ex: `v1.0.1`)
   - Faça o upload dos 3 arquivos gerados na pasta `dist/`
   - Publique a Release.
   - **Pronto!** Todos os clientes instalados receberão a atualização automaticamente.

---

### Opção 2: Servidor Próprio / CDN / Rede Interna Corporativa

Se a sua empresa hospeda arquivos em servidor próprio (Apache, Nginx, AWS S3, etc.):

1. Configure no `package.json`:
   ```json
   "publish": [
     {
       "provider": "generic",
       "url": "https://downloads.suaempresa.com.br/gestao-equipes/"
     }
   ]
   ```
2. Ao compilar com `npm run dist:installer`, copie os arquivos da pasta `dist/` para o diretório web do servidor.

---

### Opção 3: Teste e Demonstração Local (Sem Internet)

Você pode simular todo o fluxo de atualização em sua própria máquina de desenvolvimento:

1. **Inicie o servidor local de updates**:
   ```powershell
   npm run update:serve
   ```
   *(Ele roda em `http://127.0.0.1:4000/updates/` servindo os arquivos da pasta `dist/`)*

2. **Abra o aplicativo apontando para o servidor de teste**:
   No terminal PowerShell:
   ```powershell
   $env:UPDATE_SERVER_URL = "http://127.0.0.1:4000/updates/"
   npm run desktop
   ```

3. **Para simular uma versão nova**:
   - Gere um instalador com versão maior (ex: `1.0.1` no `package.json`)
   - Execute o app versão `1.0.0`
   - Clique em **"Ajuda > Verificar Atualizações..."**
   - O sistema detectará a versão `1.0.1`, fará o download com progresso e solicitará o reinício para instalação automática!

---

## 🛠️ Estrutura de Código

| Arquivo | Função no Sistema de Atualização |
|---|---|
| `electron-main.js` | Configura o `autoUpdater`, eventos de download, barra de progresso no Windows e diálogos nativos. |
| `server.js` | Expõe as rotas `/api/desktop/info` e `/api/desktop/check-updates`. |
| `public/app.js` | Botão `⟳ Verificar Atualizações` no menu do usuário e toasts informativos. |
| `scripts/serve-updates.js` | Servidor HTTP local leve para testes e homologação sem internet. |
| `package.json` | Configuração de publicação (`publish`), scripts de build e controle semântico de versão. |
