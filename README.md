# Sorveteria_site_oficial

Sistema web para gerenciamento de sorveteria, com frontend servido pelo Express, API Node.js e banco PostgreSQL.

## Requisitos
- Node.js 18 ou superior
- PostgreSQL 13 ou superior

## Configuração
1. Crie um banco PostgreSQL chamado `projeto_sorveteria` (ou escolha outro nome em `DB_NAME`).
2. Copie `Back-end/.env.example` para `Back-end/.env` e informe a senha real do PostgreSQL e uma chave JWT própria.
3. No terminal, na pasta do projeto, execute:

```bash
npm run install:backend
npm start
```

4. Acesse `http://localhost:3000`.

Na primeira inicialização, o servidor cria as tabelas ausentes e aplica migrações compatíveis com as estruturas anteriores do projeto. O banco precisa existir e o usuário informado precisa ter permissão para criar/alterar tabelas e índices.

## Páginas
- `login.html`: autenticação
- `cadastro.html`: cadastro
- `vendas.html`: registro e histórico de vendas
- `produtos.html`: gerenciamento de produtos
- `relatorio.html`: relatórios e gráficos
- `funcionarios.html`: gerenciamento de funcionários (administrador)

## Observações
- O preço usado na venda é sempre consultado no banco; o navegador não define o preço final.
- A venda e a baixa de estoque são realizadas em uma transação. Se algum item falhar, toda a operação é desfeita.
- O arquivo `.env` não deve ser enviado ao repositório.
- O cadastro inicial de usuário pode ser realizado em `cadastro.html`.
