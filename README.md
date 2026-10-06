# Gestão de Equipes

Node.js + Express + **PostgreSQL**, front-end SPA responsivo (HTML/CSS/JS puro).

## Como rodar

1. Tenha um PostgreSQL ativo (ou `docker compose up -d`).
2. Ajuste `DATABASE_URL` no `.env` (padrão: `postgresql://postgres:postgres@localhost:5432/gestao_equipes`).
3. `npm install`
4. `npm run db:setup` — cria o banco, aplica `schema.sql` e carrega dados iniciais (`-- --base` para apenas o admin).
5. `npm start` → http://localhost:3000

Contas de demonstração:

| E-mail | Senha | Perfil |
|---|---|---|
| admin@empresa.com | admin123 | Administrador |
| lider@empresa.com | lider123 | Líder |
| operador1@empresa.com … operador4@empresa.com | operador123 | Operador |

## Autorização: Usuário → Perfil → Permissões

`usuarios.perfil_id → perfis ← perfil_permissoes → permissoes`. O cargo (`cargos`) é só informação organizacional.
As permissões são recarregadas do banco a cada requisição, então mudar um perfil vale imediatamente.
O backend valida cada rota; o front apenas esconde menus/botões.

Permissões: `usuarios.gerenciar`, `cargos.gerenciar`, `perfis.gerenciar`, `permissoes.gerenciar`, `equipe.visualizar`,
`wiki.acessar/criar/editar/excluir`, `onevone.gerenciar/criar/proprios`, `avaliacoes.gerenciar/realizar/proprias`.

Escopo de dados: `*.gerenciar` vê tudo; `onevone.criar` / `avaliacoes.realizar` veem o que o próprio usuário criou;
`*.proprios` veem apenas registros em que são o operador/avaliado.

## Regras
- Notas de 1,0 a 5,0 (passos de 0,5), validadas na API e por `CHECK` no banco; média calculada no servidor.
- Avaliações pendentes (dashboard) = operadores ativos sem avaliação no mês corrente. 1v1 pendentes = status Agendado.
- O perfil Administrador é protegido (não excluível, permissões travadas) para evitar perda de acesso.
