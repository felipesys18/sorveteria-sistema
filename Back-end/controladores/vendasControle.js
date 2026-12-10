import { pool } from '../src/database.js';

export const registroVendas = async (req, res) => {
  const { cliente, forma_pagamento, desconto = 0, produtos } = req.body || {};
  if (!String(cliente || '').trim() || !forma_pagamento || !Array.isArray(produtos) || produtos.length === 0) {
    return res.status(400).json({ error: 'Informe cliente, forma de pagamento e pelo menos um produto.' });
  }

  const descontoNumero = Number(desconto);
  if (!Number.isFinite(descontoNumero) || descontoNumero < 0 || descontoNumero > 100) {
    return res.status(400).json({ error: 'O desconto deve estar entre 0 e 100%.' });
  }
  const itensRecebidos = produtos.map((p) => ({
    produto_id: Number(p.produto_id),
    quantidade: Number(p.quantidade),
  }));
  if (itensRecebidos.some((p) => !Number.isInteger(p.produto_id) || p.produto_id <= 0 || !Number.isInteger(p.quantidade) || p.quantidade <= 0)) {
    return res.status(400).json({ error: 'Um ou mais itens da venda são inválidos.' });
  }
  const quantidadesAgrupadas = new Map();
  for (const item of itensRecebidos) {
    quantidadesAgrupadas.set(item.produto_id, (quantidadesAgrupadas.get(item.produto_id) || 0) + item.quantidade);
  }
  const itens = Array.from(quantidadesAgrupadas, ([produto_id, quantidade]) => ({ produto_id, quantidade }));

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let subtotal = 0;
    const itensComPreco = [];
    for (const item of itens) {
      const encontrado = await client.query(
        'SELECT id, nome, preco, estoque FROM produtos WHERE id = $1 AND ativo = TRUE FOR UPDATE',
        [item.produto_id]
      );
      if (!encontrado.rowCount) throw new Error(`Produto ${item.produto_id} não encontrado ou inativo.`);
      const produto = encontrado.rows[0];
      if (Number(produto.estoque) < item.quantidade) throw new Error(`Estoque insuficiente para ${produto.nome}. Disponível: ${produto.estoque}.`);
      const preco = Number(produto.preco);
      subtotal += preco * item.quantidade;
      itensComPreco.push({ ...item, preco });
    }

    const total = Number((subtotal * (1 - descontoNumero / 100)).toFixed(2));
    const venda = await client.query(
      `INSERT INTO vendas (cliente, forma_pagamento, desconto, precototal)
       VALUES ($1, $2, $3, $4) RETURNING id, data_venda`,
      [String(cliente).trim(), String(forma_pagamento), descontoNumero, total]
    );
    const vendaId = venda.rows[0].id;
    for (const item of itensComPreco) {
      await client.query(
        `INSERT INTO itens_venda (venda_id, produto_id, quantidade, preco_unitario)
         VALUES ($1, $2, $3, $4)`,
        [vendaId, item.produto_id, item.quantidade, item.preco]
      );
      await client.query('UPDATE produtos SET estoque = estoque - $1, atualizado_em = CURRENT_TIMESTAMP WHERE id = $2', [item.quantidade, item.produto_id]);
    }
    await client.query('COMMIT');
    return res.status(201).json({ mensagem: 'Venda registrada com sucesso.', venda_id: vendaId, subtotal, total });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Erro ao registrar venda:', error);
    return res.status(400).json({ error: error.message || 'Não foi possível registrar a venda.' });
  } finally {
    client.release();
  }
};

export const listarVendas = async (_req, res) => {
  try {
    const resultado = await pool.query(`
      SELECT v.id, v.cliente, v.forma_pagamento, v.desconto,
        v.precototal AS total, v.data_venda,
        COALESCE(json_agg(json_build_object(
          'id', iv.id, 'produto_id', iv.produto_id, 'produto_nome', p.nome,
          'categoria', p.categoria, 'quantidade', iv.quantidade, 'preco', iv.preco_unitario,
          'custo', COALESCE(p.custo, 0)
        ) ORDER BY iv.id) FILTER (WHERE iv.id IS NOT NULL), '[]'::json) AS produtos
      FROM vendas v
      LEFT JOIN itens_venda iv ON iv.venda_id = v.id
      LEFT JOIN produtos p ON p.id = iv.produto_id
      GROUP BY v.id
      ORDER BY v.data_venda DESC, v.id DESC
      LIMIT 500
    `);
    return res.json(resultado.rows);
  } catch (error) {
    console.error('Erro ao listar vendas:', error);
    return res.status(500).json({ error: 'Erro ao listar vendas. Verifique a estrutura do banco de dados.' });
  }
};
