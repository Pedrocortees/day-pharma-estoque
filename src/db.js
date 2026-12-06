const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

function openDb(file = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'estoque.db')) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE IF NOT EXISTS produtos(
      id INTEGER PRIMARY KEY, codigo TEXT NOT NULL UNIQUE, nome TEXT NOT NULL,
      categoria TEXT NOT NULL, estoque_minimo INTEGER NOT NULL CHECK(estoque_minimo>=0));
    CREATE TABLE IF NOT EXISTS lotes(
      id INTEGER PRIMARY KEY, produto_id INTEGER NOT NULL REFERENCES produtos(id),
      lote TEXT NOT NULL UNIQUE, validade TEXT NOT NULL, local TEXT NOT NULL,
      quantidade INTEGER NOT NULL CHECK(quantidade>=0));
    CREATE TABLE IF NOT EXISTS movimentacoes(
      id INTEGER PRIMARY KEY AUTOINCREMENT, lote_id INTEGER NOT NULL REFERENCES lotes(id),
      tipo TEXT NOT NULL CHECK(tipo IN('ENTRADA','SAIDA')), quantidade INTEGER NOT NULL CHECK(quantidade>0),
      data TEXT NOT NULL, observacao TEXT NOT NULL DEFAULT '');
    CREATE INDEX IF NOT EXISTS idx_lotes_produto ON lotes(produto_id);
    CREATE INDEX IF NOT EXISTS idx_mov_lote ON movimentacoes(lote_id);`);
  if (!db.prepare('SELECT 1 FROM produtos').get()) {
    const s = require('./seed.json');
    db.transaction(() => {
      for (const p of s.produtos) db.prepare('INSERT INTO produtos VALUES(?,?,?,?,?)').run(p.id, p.codigo, p.nome, p.categoria, p.estoqueMinimo);
      for (const l of s.lotes) db.prepare('INSERT INTO lotes VALUES(?,?,?,?,?,?)').run(l.id, l.produtoId, l.lote, l.validade, l.local, l.quantidade);
      for (const m of s.movimentacoes) db.prepare('INSERT INTO movimentacoes VALUES(?,?,?,?,?,?)').run(m.id, m.loteId, m.tipo, m.quantidade, m.data, m.observacao);
    })();
  }
  return db;
}
module.exports = { openDb };