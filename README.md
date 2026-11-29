# Falls Car

Protótipo funcional de locação de carros e motos. A interface usa HTML, CSS e JavaScript; a API usa Cloudflare Worker e D1 (SQLite local durante o desenvolvimento). Os pagamentos, comprovantes e mensagens são **simulados**: o site não cobra nem envia e-mail ou WhatsApp.

## Rodar localmente

Requer Node.js e npm. No terminal, na pasta deste projeto:

```powershell
npm install
npm run base:local
npm run dev
```

Abra `http://localhost:8788/`. Se essa porta estiver ocupada, use `npm run dev:8790` e abra `http://localhost:8790/`. `base:local` aplica as migrações e **restaura a base de demonstração**, apagando reservas, contas e pedidos criados anteriormente no D1 local. Execute esse comando apenas na primeira preparação ou quando quiser recomeçar a demonstração. `npm run dev` e `npm run dev:8790` geram `.dist`, aplicam somente migrações pendentes e iniciam o Worker sem restaurar o banco; reiniciar o servidor preserva os dados locais. A pasta `.dist` e o banco `.wrangler` não são versionados.

Para rodar a suíte automatizada: `npm test`. Para gerar somente os arquivos do site: `npm run pacote`.

## Organização

| Caminho | Função |
|---|---|
| `figma/` | Página inicial, imagens, vídeos e busca inicial |
| `claude/` | Busca, reserva, conta do cliente e área administrativa |
| `server/` | API, regras, sessões, pós-venda e migrações D1 |
| `scripts/` | Empacotamento e preparação explícita da base local |
| `tests/` | Testes das regras e contratos da API |

A reserva confirmada só aparece após aprovação do pagamento no simulador. Para planos semanais, a primeira semana confirma a reserva e as seguintes podem ser pagas antecipadamente na conta. O atendimento, o envio de mensagens e o comprovante são demonstrações, sem integração externa. A validação de CNH é declaratória e simulada, conforme o escopo de interface do trabalho. As políticas de caução, proteção e cancelamento exibidas no protótipo são parâmetros demonstrativos enquanto as condições finais não forem definidas com o professor.

As regras vigentes e divergências estão registradas em `../Documentacao_GoogleDocs_snapshot.md`, `../Verificacao_Documentacao_GoogleDocs.md` e no relatório de correção. O Google Doc é a fonte principal; consulte a revisão online antes de alterar regras de negócio.
