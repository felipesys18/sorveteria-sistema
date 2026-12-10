import { pool } from "../src/database.js";

// CADASTRAR PRODUTO
export const cadastrarProduto = async (req, res) => {
  const { nome, categoria, preco, custo, estoque, descricao, ativo } = req.body;

  const nomeLimpo = typeof nome === 'string' ? nome.trim() : '';
  const categoriaLimpa = typeof categoria === 'string' ? categoria.trim() : '';
  const precoNumero = Number(preco);
  const custoNumero = Number(custo);
  const estoqueNumero = Number(estoque);
  if (!nomeLimpo || !categoriaLimpa || !Number.isFinite(precoNumero) || precoNumero < 0 ||
      !Number.isFinite(custoNumero) || custoNumero < 0 ||
      !Number.isInteger(estoqueNumero) || estoqueNumero < 0) {
    return res.status(400).json({ mensagem: "Campos obrigatórios faltando" });
  }

  const lucro = precoNumero - custoNumero;
  const margem = custoNumero > 0
    ? Number(((precoNumero - custoNumero) / custoNumero * 100).toFixed(2))
    : 0;

  try {
    const resultado = await pool.query(
      `
      INSERT INTO produtos (nome, categoria, preco, custo, lucro, margem, estoque, descricao, ativo)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *;
      `,
      [nomeLimpo, categoriaLimpa, precoNumero, custoNumero, lucro, margem, estoqueNumero, descricao || '', ativo !== false]
    );

    res.status(201).json({
      mensagem: "Produto cadastrado com sucesso",
      produto: resultado.rows[0]
    });

  } catch (erro) {
    console.error('ERRO AO CADASTRAR PRODUTO:', erro.message);
    console.error('Detalhes completos:', erro);
    res.status(500).json({ mensagem: "Erro ao cadastrar produto: " + erro.message });
  }
};

// LISTAR PRODUTOS
export const listarProdutos = async (req, res) => {
  try {
    const resultado = await pool.query("SELECT * FROM produtos ORDER BY id");
    res.json(resultado.rows);
  } catch (erro) {
    res.status(500).json({ mensagem: "Erro ao listar produtos" });
  }
};

export const atualizarProduto = async (req, res) => {
  const { id } = req.params;
  const { nome, categoria, preco, custo, estoque, descricao, ativo } = req.body;
  const nomeLimpo = typeof nome === 'string' ? nome.trim() : '';
  const categoriaLimpa = typeof categoria === 'string' ? categoria.trim() : '';
  const precoNumero = Number(preco);
  const custoNumero = Number(custo);
  const estoqueNumero = Number(estoque);

  if (!id || !nomeLimpo || !categoriaLimpa || !Number.isFinite(precoNumero) || precoNumero < 0 ||
      !Number.isFinite(custoNumero) || custoNumero < 0 ||
      !Number.isInteger(estoqueNumero) || estoqueNumero < 0) {
    return res.status(400).json({ mensagem: "Dados do produto inválidos" });
  }

  const lucro = precoNumero - custoNumero;
  const margem = custoNumero > 0
    ? Number(((lucro / custoNumero) * 100).toFixed(2))
    : 0;

  try {
    const resultado = await pool.query(
      `UPDATE produtos
       SET nome=$1, categoria=$2, preco=$3, custo=$4, lucro=$5, margem=$6,
           estoque=$7, descricao=$8, ativo=$9, atualizado_em=CURRENT_TIMESTAMP
       WHERE id=$10
       RETURNING *`,
      [nomeLimpo, categoriaLimpa, precoNumero, custoNumero, lucro, margem, estoqueNumero, descricao || "", ativo !== false, id]
    );
    if (resultado.rows.length === 0) {
      return res.status(404).json({ mensagem: "Produto não encontrado" });
    }
    res.json({ mensagem: "Produto atualizado com sucesso", produto: resultado.rows[0] });
  } catch (erro) {
    console.error("Erro ao atualizar produto:", erro);
    res.status(500).json({ mensagem: "Erro ao atualizar produto" });
  }
};

// DELETAR PRODUTO
export const deletarProduto = async (req, res) => {
  const { id } = req.params;

  if (!id) {
    return res.status(400).json({ mensagem: "ID do produto não fornecido" });
  }

  try {
    // Primeiro, verifica se produto existe
    const verificacao = await pool.query(
      "SELECT * FROM produtos WHERE id = $1;",
      [id]
    );

    if (verificacao.rows.length === 0) {
      return res.status(404).json({ mensagem: "Produto não encontrado" });
    }

    const produtoAntigo = verificacao.rows[0];

    // Deletar o produto
    await pool.query(
      "DELETE FROM produtos WHERE id = $1;",
      [id]
    );

    res.json({
      mensagem: "Produto deletado com sucesso",
      produto: produtoAntigo
    });

  } catch (erro) {
    // Produtos que já aparecem em vendas são preservados para não quebrar o histórico.
    if (erro.code === '23503') {
      try {
        const inativado = await pool.query(
          'UPDATE produtos SET ativo = FALSE, atualizado_em = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *',
          [id]
        );
        return res.json({ mensagem: 'Produto possui vendas vinculadas e foi inativado para preservar o histórico.', produto: inativado.rows[0] });
      } catch (erroInativar) {
        console.error('Erro ao inativar produto:', erroInativar);
      }
    }
    console.error('ERRO AO DELETAR PRODUTO:', erro.message);
    return res.status(500).json({ mensagem: 'Erro ao deletar produto: ' + erro.message });
  }
};
