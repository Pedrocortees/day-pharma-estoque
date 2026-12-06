const express = require('express');
const path = require('path');
const DIAS_PADRAO = 90;
const DIAS_SQL = "CAST(julianday(validade)-julianday('now') AS INTEGER)";

function createApp(db) {
  const app = express();
  app.use(express.json());
  app.use(express.static(path.join(__dirname, '..', 'public')));
  const erro = (res, s, m) => res.status(s).json({ erro: m });

  app.get('/api/locais', (_q, res) =>
    res.json(db.prepare('SELECT DISTINCT local FROM lotes ORDER BY local').all().map(x => x.local)));

  // Produtos com lotes aninhados. q: nome, código ou lote. local: filtra os lotes.
  app.get('/api/produtos', (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const local = String(req.query.local || '');
    const prods = db.prepare('SELECT id,codigo,nome,categoria,estoque_minimo AS estoqueMinimo FROM produtos ORDER BY nome').all();
    const lotes = db.prepare(`SELECT id,produto_id AS produtoId,lote,validade,local,quantidade,${DIAS_SQL} AS diasParaVencer FROM lotes ORDER BY validade`).all();
    const out = [];
    for (const p of prods) {
      const todos = lotes.filter(l => l.produtoId === p.id);
      const total = todos.reduce((s, l) => s + l.quantidade, 0);
      const casaProduto = !q || p.nome.toLowerCase().includes(q) || p.codigo.toLowerCase().includes(q);
      const ls = todos.filter(l => (!local || l.local === local) && (casaProduto || l.lote.toLowerCase().includes(q)));
      if (ls.length) out.push({ ...p, total, abaixoMinimo: total < p.estoqueMinimo, lotes: ls });
    }
    res.json(out);
  });

  app.get('/api/alertas', (req, res) => {
    const dias = Math.max(0, parseInt(req.query.dias) || DIAS_PADRAO);
    const vencendo = db.prepare(`SELECT l.id,l.lote,l.validade,l.local,l.quantidade,p.nome,p.codigo,
        CAST(julianday(l.validade)-julianday('now') AS INTEGER) AS diasParaVencer
      FROM lotes l JOIN produtos p ON p.id=l.produto_id
      WHERE l.quantidade>0 AND julianday(l.validade)-julianday('now')<=? ORDER BY l.validade`).all(dias);
    const abaixoMinimo = db.prepare(`SELECT p.id,p.codigo,p.nome,p.estoque_minimo AS estoqueMinimo,COALESCE(SUM(l.quantidade),0) AS total
      FROM produtos p LEFT JOIN lotes l ON l.produto_id=p.id GROUP BY p.id HAVING total<p.estoque_minimo ORDER BY p.nome`).all();
    res.json({ dias, vencendo, abaixoMinimo });
  });

  app.get('/api/movimentacoes', (req, res) => {
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 50, 1), 200);
    res.json(db.prepare(`SELECT m.id,m.tipo,m.quantidade,m.data,m.observacao,l.lote,l.local,p.nome,p.codigo
      FROM movimentacoes m JOIN lotes l ON l.id=m.lote_id JOIN produtos p ON p.id=l.produto_id
      ORDER BY m.data DESC,m.id DESC LIMIT ?`).all(limit));
  });

  // Leitura + validação + escrita na mesma transação: evita saldo negativo em concorrência.
  const mover = db.transaction((loteId, tipo, qtd, obs) => {
    const l = db.prepare('SELECT quantidade FROM lotes WHERE id=?').get(loteId);
    if (!l) return { s: 404, m: 'Lote não encontrado.' };
    const novo = tipo === 'ENTRADA' ? l.quantidade + qtd : l.quantidade - qtd;
    if (novo < 0) return { s: 422, m: `Saída maior que o estoque do lote (disponível: ${l.quantidade}).` };
    db.prepare('UPDATE lotes SET quantidade=? WHERE id=?').run(novo, loteId);
    db.prepare('INSERT INTO movimentacoes(lote_id,tipo,quantidade,data,observacao) VALUES(?,?,?,?,?)')
      .run(loteId, tipo, qtd, new Date().toISOString(), obs);
    return { novo };
  });

  app.post('/api/movimentacoes', (req, res) => {
    const { loteId, tipo, quantidade, observacao = '' } = req.body || {};
    if (!Number.isInteger(loteId)) return erro(res, 400, 'Lote inválido.');
    if (!['ENTRADA', 'SAIDA'].includes(tipo)) return erro(res, 400, 'Tipo deve ser ENTRADA ou SAIDA.');
    if (!Number.isInteger(quantidade) || quantidade <= 0 || quantidade > 1000000)
      return erro(res, 400, 'Quantidade deve ser um número inteiro maior que zero.');
    if (typeof observacao !== 'string' || observacao.length > 200) return erro(res, 400, 'Observação deve ter até 200 caracteres.');
    const r = mover(loteId, tipo, quantidade, observacao.trim());
    r.m ? erro(res, r.s, r.m) : res.status(201).json({ quantidade: r.novo });
  });

  app.use('/api', (_q, res) => erro(res, 404, 'Rota não encontrada.'));
  app.use((e, _q, res, _n) => {
    if (e.type === 'entity.parse.failed') return erro(res, 400, 'JSON inválido.');
    console.error(e); erro(res, 500, 'Erro interno. Tente novamente.');
  });
  return app;
}
module.exports = { createApp };