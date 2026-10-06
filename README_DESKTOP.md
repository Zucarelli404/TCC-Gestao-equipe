# Gestão de Equipes — Versão Desktop (Windows .EXE com Chromium)

Este projeto agora possui versão nativa para desktop Windows com **Chromium integrado (via Electron)**, banco de dados **PostgreSQL embutido (PGlite)** e instalador completo **NSIS**.

---

## 📦 Executáveis Gerados (Pasta `dist/`)

Após o processo de compilação, os seguintes arquivos estão disponíveis na pasta `dist/`:

| Arquivo | Tipo | Descrição |
| :--- | :--- | :--- |
| **`Gestão de Equipes Setup 1.0.0.exe`** | **Instalador Oficial (NSIS)** | Assistente de instalação tradicional do Windows. Cria atalho na Área de Trabalho, no Menu Iniciar e adiciona desinstalador no Painel de Controle do Windows. |
| **`Gestão de Equipes 1.0.0.exe`** | **Versão Portátil (Portable)** | Executável único. Basta dar duplo clique para abrir o sistema diretamente, sem necessidade de instalação prévia. |
| **`win-unpacked/`** | **Pasta Descompactada** | Versão descompactada com o executável `Gestão de Equipes.exe` pronto para teste ou distribuição em rede local. |

---

## ⚙️ Características Técnicas do Aplicativo Desktop

1. **Chromium Embutido**: Não depende de navegadores externos instalados (Chrome, Edge ou Firefox). A interface roda em uma janela nativa dedicada com aceleração de hardware.
2. **PostgreSQL Embutido (Zero Configuração)**:
   - Se o usuário não possuir um servidor PostgreSQL externo configurado, o aplicativo utiliza automaticamente o **PGlite (PostgreSQL compilado em WebAssembly)**.
   - Os dados são salvos de forma persistente na pasta do usuário em `%APPDATA%\Gestão de Equipes\database`, preservando todas as alterações, novos usuários, avaliações e 1v1 entre reinicializações.
3. **Instância Única**: Impede abertura de janelas duplicadas por engano, restaurando a janela já aberta caso o executável seja acionado novamente.
4. **Segurança**: Contexto isolado (`contextIsolation: true`), sandbox ativado e menus nativos com atalhos de teclado (F5 para atualizar, F11 para tela cheia, Ctrl+Shift+I para DevTools).
5. **Ícone Personalizado**: Ícone moderno gerado especificamente para a identidade visual do sistema (`build/icon.ico` e `build/icon.png`).

---

## 🚀 Comandos para Desenvolvimento e Recompilação

No terminal do projeto, você pode usar os seguintes scripts do `package.json`:

* **Modo Desktop para Desenvolvimento:**
  ```bash
  npm run desktop
  ```
  *(Inicia o app desktop imediatamente sem precisar compilar o instalador)*

* **Compilar Novos Instaladores e Executáveis:**
  ```bash
  npm run dist
  ```
  *(Gera tanto o instalador Setup `.exe` quanto a versão Portable `.exe` na pasta `dist/`)*

* **Compilar apenas o Instalador NSIS:**
  ```bash
  npm run dist:installer
  ```

* **Compilar apenas a versão Portátil:**
  ```bash
  npm run dist:portable
  ```
