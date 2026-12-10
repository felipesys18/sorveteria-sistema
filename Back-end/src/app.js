import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';

// IMPORTAÇÃO DAS ROTAS (PASTAS REAIS DO PROJETO)
import usuarioRota from '../Rotas/usuarioRota.js';
import vendasRota from '../Rotas/vendasRotas.js';
import produtosRota from '../Rotas/produtosRota.js';
import relatorioRota from '../Rotas/relatorioRota.js';
import { inicializarBanco } from './database.js';

const app = express();
const port = Number(process.env.PORT || 3000);

// MIDDLEWARES
app.use(cors());
app.use(express.json());

// LOGGER SIMPLES (AJUDA MUITO A DEBUGAR)
app.use((req, res, next) => {
  console.log(`[HTTP] ${req.method} ${req.url}`);
  next();
});

// CONFIGURAÇÃO PARA SERVIR O FRONTEND
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const staticPath = path.join(
  __dirname,
  '../../Interface grafica/Telas'
);

app.use(express.static(staticPath));

// ROTAS DA API
app.get('/api/health', (_req, res) => res.json({ ok: true, message: 'API da sorveteria funcionando' }));
app.use('/api/usuario', usuarioRota);
app.use('/api/vendas', vendasRota);
app.use('/api/produtos', produtosRota);
app.use('/api/relatorio', relatorioRota);

// SERVIDOR
app.use((req, res) => {
  res.status(404).json({ error: 'Rota não encontrada' });
});

app.use((error, req, res, next) => {
  console.error(error);
  res.status(500).json({ error: 'Erro interno do servidor' });
});

async function iniciarServidor() {
  try {
    await inicializarBanco();
    app.listen(port, () => {
      console.log(`Servidor rodando em http://localhost:${port}`);
    });
  } catch (error) {
    console.error('Não foi possível iniciar o servidor:', error.message);
    process.exitCode = 1;
  }
}

iniciarServidor();
