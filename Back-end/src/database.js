
import pg from 'pg';

const { Pool } = pg;

export const pool = new Pool({
    user: process.env.DB_USER || 'postgres',
    host: process.env.DB_HOST || 'localhost',
    database: process.env.DB_NAME || 'projeto_sorveteria',
    password: process.env.DB_PASSWORD || '1234',
    port: Number(process.env.DB_PORT) || 5432
});

pool.on('connect', () => {
    console.log('Conectado ao PostgreSQL!');
});

pool.on('error', (erro) => {
    console.error('Erro na conexão com PostgreSQL:', erro);
});

async function colunaExiste(tabela, coluna) {
    const resultado = await pool.query(
        `SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
        AND table_name = $1
        AND column_name = $2`,
        [tabela, coluna]
    );

    return resultado.rowCount > 0;
}


export async function inicializarBanco() {
  // Usuários
  await pool.query(`CREATE TABLE IF NOT EXISTS usuario (
    id SERIAL PRIMARY KEY,
    nome VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    senha VARCHAR(255) NOT NULL,
    cargo VARCHAR(100) NOT NULL
  )`);
  await pool.query(`ALTER TABLE usuario
    ADD COLUMN IF NOT EXISTS nome VARCHAR(255),
    ADD COLUMN IF NOT EXISTS email VARCHAR(255),
    ADD COLUMN IF NOT EXISTS senha VARCHAR(255),
    ADD COLUMN IF NOT EXISTS cargo VARCHAR(100)`);
  await pool.query(`UPDATE usuario SET nome = COALESCE(NULLIF(nome, ''), 'Usuário'),
    email = COALESCE(NULLIF(email, ''), 'usuario-' || id || '@local.invalid'),
    senha = COALESCE(senha, ''), cargo = COALESCE(NULLIF(cargo, ''), 'funcionario')`);
  await pool.query(`DELETE FROM usuario a USING usuario b
    WHERE a.id > b.id AND LOWER(TRIM(a.email)) = LOWER(TRIM(b.email))`);
  await pool.query('CREATE UNIQUE INDEX IF NOT EXISTS usuario_email_unique ON usuario (LOWER(TRIM(email)))');

  // Produtos: também migra bancos antigos que usavam a coluna valor.
  await pool.query(`CREATE TABLE IF NOT EXISTS produtos (
    id SERIAL PRIMARY KEY, nome VARCHAR(255) NOT NULL, categoria VARCHAR(100),
    preco NUMERIC(10,2) NOT NULL DEFAULT 0, custo NUMERIC(10,2) NOT NULL DEFAULT 0,
    lucro NUMERIC(10,2) DEFAULT 0, margem NUMERIC(10,2) DEFAULT 0,
    estoque INTEGER NOT NULL DEFAULT 0, descricao TEXT DEFAULT '',
    ativo BOOLEAN NOT NULL DEFAULT TRUE, criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`);
  await pool.query(`ALTER TABLE produtos
    ADD COLUMN IF NOT EXISTS nome VARCHAR(255),
    ADD COLUMN IF NOT EXISTS categoria VARCHAR(100),
    ADD COLUMN IF NOT EXISTS preco NUMERIC(10,2) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS custo NUMERIC(10,2) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS lucro NUMERIC(10,2) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS margem NUMERIC(10,2) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS estoque INTEGER DEFAULT 0,
    ADD COLUMN IF NOT EXISTS descricao TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS ativo BOOLEAN DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN IF NOT EXISTS atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP`);
  if (await colunaExiste('produtos', 'valor')) {
   await pool.query(`UPDATE produtos
    SET preco = CASE
    WHEN (preco IS NULL OR preco = 0) AND BTRIM(valor::text) ~ '^[0-9]+([.,][0-9]+)?$'
    THEN REPLACE(BTRIM(valor::text), ',', '.')::numeric
    ELSE COALESCE(preco, 0)
    END`);
  }
  if (await colunaExiste('produtos', 'preco')) {
    await pool.query('UPDATE produtos SET preco = COALESCE(preco, 0), custo = COALESCE(custo, 0), estoque = COALESCE(estoque, 0), nome = COALESCE(NULLIF(nome, \'\'), \'Produto\')');
  }

  // Vendas: mantém compatibilidade com versões antigas da tabela.
  await pool.query(`CREATE TABLE IF NOT EXISTS vendas (
    id SERIAL PRIMARY KEY, cliente VARCHAR(255) NOT NULL DEFAULT 'Cliente não informado',
    forma_pagamento VARCHAR(50) NOT NULL DEFAULT 'não informado',
    desconto NUMERIC(10,2) NOT NULL DEFAULT 0,
    precototal NUMERIC(10,2) NOT NULL DEFAULT 0,
    data_venda TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`);
  await pool.query(`ALTER TABLE vendas
    ADD COLUMN IF NOT EXISTS cliente VARCHAR(255) DEFAULT 'Cliente não informado',
    ADD COLUMN IF NOT EXISTS forma_pagamento VARCHAR(50) DEFAULT 'não informado',
    ADD COLUMN IF NOT EXISTS desconto NUMERIC(10,2) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS precototal NUMERIC(10,2) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS data_venda TIMESTAMP DEFAULT CURRENT_TIMESTAMP`);
  if (await colunaExiste('vendas', 'preco_total')) {
    await pool.query('UPDATE vendas SET precototal = COALESCE(NULLIF(precototal, 0), preco_total, 0)');
  }
  await pool.query(`UPDATE vendas SET cliente = COALESCE(NULLIF(cliente, ''), 'Cliente não informado'),
    forma_pagamento = COALESCE(NULLIF(forma_pagamento, ''), 'não informado'),
    desconto = COALESCE(desconto, 0), precototal = COALESCE(precototal, 0),
    data_venda = COALESCE(data_venda, CURRENT_TIMESTAMP)`);
  // Colunas obrigatórias de modelos antigos não devem bloquear novas vendas multi-itens.
  for (const coluna of ['produto_id', 'quantidade', 'preco_total']) {
    if (await colunaExiste('vendas', coluna)) {
      await pool.query(`ALTER TABLE vendas ALTER COLUMN ${coluna} DROP NOT NULL`);
    }
  }

  await pool.query(`CREATE TABLE IF NOT EXISTS itens_venda (
    id SERIAL PRIMARY KEY,
    venda_id INTEGER NOT NULL REFERENCES vendas(id) ON DELETE CASCADE,
    produto_id INTEGER NOT NULL REFERENCES produtos(id),
    quantidade INTEGER NOT NULL CHECK (quantidade > 0),
    preco_unitario NUMERIC(10,2) NOT NULL CHECK (preco_unitario >= 0),
    data_criacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`);
  await pool.query(`ALTER TABLE itens_venda
    ADD COLUMN IF NOT EXISTS venda_id INTEGER,
    ADD COLUMN IF NOT EXISTS produto_id INTEGER,
    ADD COLUMN IF NOT EXISTS quantidade INTEGER DEFAULT 1,
    ADD COLUMN IF NOT EXISTS preco_unitario NUMERIC(10,2) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS data_criacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP`);
  if (await colunaExiste('itens_venda', 'preco')) {
    await pool.query('UPDATE itens_venda SET preco_unitario = COALESCE(NULLIF(preco_unitario, 0), preco, 0)');
  }
  if (await colunaExiste('vendas', 'produto_id') && await colunaExiste('vendas', 'quantidade')) {
    const temPrecoTotal = await colunaExiste('vendas', 'preco_total');
    const expressaoPreco = temPrecoTotal ? 'COALESCE(v.preco_total / NULLIF(v.quantidade, 0), 0)' : '0';
    await pool.query(`INSERT INTO itens_venda (venda_id, produto_id, quantidade, preco_unitario)
      SELECT v.id, v.produto_id, v.quantidade, ${expressaoPreco}
      FROM vendas v
      WHERE v.produto_id IS NOT NULL AND v.quantidade > 0
        AND EXISTS (SELECT 1 FROM produtos p WHERE p.id = v.produto_id)
        AND NOT EXISTS (SELECT 1 FROM itens_venda iv WHERE iv.venda_id = v.id)`);
  }
  await pool.query('CREATE INDEX IF NOT EXISTS idx_itens_venda_id ON itens_venda(venda_id)');
  await pool.query('CREATE INDEX IF NOT EXISTS idx_produtos_categoria ON produtos(categoria)');
  await pool.query('CREATE INDEX IF NOT EXISTS idx_vendas_data ON vendas(data_venda)');

  console.log('Banco de dados verificado e atualizado.');
}
