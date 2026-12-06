const test = require('node:test');
const assert = require('node:assert');
const { openDb } = require('../src/db');
const { createApp } = require('../src/app');

async function start() {
  const server = createApp(openDb(':memory:')).listen(0);
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const call = async (p, body) => {
    const r = await fetch(base + p, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: r.status, json: await r.json() };
  };
  return { call, close: () => server.close() };
}

test('lista, busca por lote e filtra por local', async () => {
  const { call, close } = await start();
  assert.strictEqual((await call('/produtos')).json.length, 6);
  const porLote = (await call('/produtos?q=dip-b')).json;
  assert.strictEqual(porLote.length, 1);
  assert.strictEqual(porLote[0].lotes.length, 1);
  assert.strictEqual((await call('/produtos?local=VOLUMOSOS')).json.length, 1);
  close();
});

test('saída não pode deixar estoque negativo', async () => {
  const { call, close } = await start();
  const r = await call('/movimentacoes', { loteId: 103, tipo: 'SAIDA', quantidade: 30 });
  assert.strictEqual(r.status, 422);
  assert.match(r.json.erro, /disponível: 29/);
  close();
});

test('entrada e saída atualizam saldo e histórico', async () => {
  const { call, close } = await start();
  assert.strictEqual((await call('/movimentacoes', { loteId: 103, tipo: 'ENTRADA', quantidade: 10 })).json.quantidade, 39);
  assert.strictEqual((await call('/movimentacoes', { loteId: 103, tipo: 'SAIDA', quantidade: 39 })).json.quantidade, 0);
  assert.strictEqual((await call('/movimentacoes')).json.length, 6);
  close();
});

test('valida entrada inválida', async () => {
  const { call, close } = await start();
  assert.strictEqual((await call('/movimentacoes', { loteId: 103, tipo: 'SAIDA', quantidade: -1 })).status, 400);
  assert.strictEqual((await call('/movimentacoes', { loteId: 999, tipo: 'SAIDA', quantidade: 1 })).status, 404);
  close();
});

test('alertas de estoque mínimo', async () => {
  const { call, close } = await start();
  const cod = (await call('/alertas')).json.abaixoMinimo.map(p => p.codigo).sort();
  assert.deepStrictEqual(cod, ['MED-002', 'MED-005', 'MED-006']);
  close();
});