import express from "express";
import {
  cadastrarProduto,
  listarProdutos,
  atualizarProduto,
  deletarProduto
} from "../controladores/produtoControle.js";

const router = express.Router();

router.post("/", cadastrarProduto);
router.get("/", listarProdutos);
router.put("/:id", atualizarProduto);
router.delete("/:id", deletarProduto);

export default router;
