# Day Pharma · Controle de estoque

Aplicação web para controle de estoque por produto, lote e local.

## Stack e decisões
- **Node 20+ / Express**: API REST enxuta; serve também o front-end estático.
- **SQLite (better-sqlite3)**: persistência real sem precisar subir um servidor de banco. Esquema com `CHECK` (quantidade ≥ 0), chaves estrangeiras e índices.
- **Front-end em HTML/CSS/JS puro**: sem build, responsivo (mobile-first), com `aria-live`, labels e foco visível.
- **Saldo negativo**: a leitura do saldo, a validação e a escrita acontecem na **mesma transação**; o `CHECK` do banco é a segunda barreira.
- **Validação** nos dois lados (front para feedback rápido, back como fonte da verdade). Erros: 400 (dados inválidos), 404 (lote), 422 (saída maior que o saldo).
- **Estoque mínimo** é comparado com a soma dos lotes de todos os locais; o filtro de local só afeta a listagem.
- **Vencimento**: janela de 90 dias (`/api/alertas?dias=N`); lotes já vencidos aparecem como “vencido”.
- Os dados iniciais vêm de `src/seed.json` e são carregados só se o banco estiver vazio. Os lotes sem movimentação inicial (102, 104–107) entram apenas com o saldo informado.

## Como rodar
```bash
npm install
npm start            # http://localhost:3000
npm test             # testes automatizados da API
```
Docker: `docker build -t day-pharma . && docker run -p 3000:3000 -v daypharma:/data day-pharma`

Variáveis: `PORT` (3000), `DB_PATH` (`data/estoque.db`).

## API
| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/produtos?q=&local=` | Produtos com lotes (busca por nome, código ou lote) |
| GET | `/api/locais` | Locais existentes |
| GET | `/api/alertas?dias=90` | Lotes a vencer e produtos abaixo do mínimo |
| GET | `/api/movimentacoes?limit=50` | Histórico |
| POST | `/api/movimentacoes` | `{loteId, tipo: "ENTRADA"\|"SAIDA", quantidade, observacao?}` |

## Próximos passos
Autenticação e perfis, cadastro de produtos/lotes, transferência entre locais, paginação do histórico, documentação OpenAPI, testes de interface e deploy.