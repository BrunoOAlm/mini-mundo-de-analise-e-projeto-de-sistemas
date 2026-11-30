<div align="center">

# 🚗 Falls Car

### Vá além do destino.

**Protótipo funcional de uma locadora de carros e motos**, com site do cliente, área da empresa e API própria,<br>
desenvolvido para a disciplina de **Análise e Projeto de Sistemas**.

[**🌐 Ver o site publicado**](https://fallscar.faeterj.pages.dev) ·
[📄 Documento de requisitos](https://docs.google.com/document/d/1wHLhhkoZ2NcWfFPoNp6nM3j4UZhHNJzH7pnszfGDqw4/edit) ·
[🧪 Como rodar](#-como-rodar-localmente)

![HTML](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white)
![CSS](https://img.shields.io/badge/CSS3-1572B6?logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)
![Cloudflare Pages](https://img.shields.io/badge/Cloudflare%20Pages-F38020?logo=cloudflare&logoColor=white)
![D1 SQLite](https://img.shields.io/badge/Cloudflare%20D1-SQLite-003B57?logo=sqlite&logoColor=white)
![Testes](https://img.shields.io/badge/testes-109%20passando-2ea44f)

<img src="docs/img/inicio.png" alt="Página inicial da Falls Car com vídeo de fundo e busca de veículos" width="900">

</div>

---

## 📚 Sumário

- [Sobre o projeto](#-sobre-o-projeto)
- [Equipe](#-equipe)
- [Telas](#-telas)
- [Funcionalidades](#-funcionalidades)
  - [Site do cliente](#site-do-cliente)
  - [Área da empresa](#área-da-empresa)
- [Regras de negócio](#-regras-de-negócio)
- [Arquitetura](#-arquitetura)
- [API](#-api)
- [Banco de dados](#-banco-de-dados)
- [Estrutura de pastas](#-estrutura-de-pastas)
- [Como rodar localmente](#-como-rodar-localmente)
- [Testes](#-testes)
- [Publicação](#-publicação)
- [Segurança](#-segurança)
- [O que é simulado](#-o-que-é-simulado)
- [Requisitos atendidos](#-requisitos-atendidos)

---

## 💡 Sobre o projeto

> *"O Sr. Water Falls, satisfeito com o último trabalho executado pela XptoTec, solicitou um novo sistema para controlar sua empresa de locação de automóveis. A Falls Car possui lojas nos principais aeroportos do país e em várias grandes cidades. A empresa precisa de um sistema que controle a localização dos automóveis, quais estão alugados, livres, reservados e em manutenção e as condições da locação, que pode incluir motorista. As reservas são feitas por internet, telefone ou diretamente nas lojas. O carro a ser alugado não precisa estar disponível na loja, mas pode estar na mesma cidade em qualquer loja. O sistema deverá alocar o carro que estiver mais próximo da retirada do veículo. O pagamento é sempre feito antecipado no cartão de crédito. O carro é alugado qualquer período. O sistema ainda deverá emitir relatórios estatísticos sobre as locações."*
>
> — Proposta do trabalho

A partir dessa proposta, levantamos **98 requisitos funcionais, 28 não funcionais e 8 regras de negócio** e montamos um protótipo que vai além das telas. O site tem conta de cliente, reservas gravadas em banco, pagamento simulado, pós-venda e uma área administrativa com perfis e escopo por loja.

| | |
|---|---|
| 🏢 **15 lojas** em **11 cidades** | 11 aeroportos (GRU, CGH, GIG, SDU, CNF, BSB, REC, SSA, POA, CWB, FOR) e 4 lojas de rua |
| 🚙 **128 veículos** | 90 carros e 38 motos em **14 grupos**, do econômico ao superesportivo |
| 🛡️ **4 proteções**, **6 acessórios**, **5 motoristas** | com preço, cobertura e estoque por loja |
| 🌎 **3 idiomas** | português, inglês e espanhol, sempre em real (R$) |

---

## 👥 Equipe

| | Integrante |
|---|---|
| 👤 | **Bruno Oliveira de Almeida** |
| 👤 | **Vladmir dos Santos Oliveira** |
| 👤 | **Carlos Eduardo de Moura Pinto (Cadu)** |

---

## 🖼️ Telas

<table>
  <tr>
    <td width="50%"><img src="docs/img/frota.png" alt="Frota com filtros por categoria e preços de referência"><br><sub><b>Frota</b>: filtros por tipo e grupo, preço de referência e botão para alugar o modelo.</sub></td>
    <td width="50%"><img src="docs/img/lojas.png" alt="Lojas em lista e mapa"><br><sub><b>Lojas</b>: busca por cidade ou aeroporto, filtro por estado, "Perto de mim" e mapa.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/img/conta.png" alt="Minha conta com reservas do cliente"><br><sub><b>Minha conta</b>: reservas, pagamentos, documentos, dados, segurança, privacidade e mensagens.</sub></td>
    <td width="50%" align="center"><img src="docs/img/celular.png" alt="Página inicial no celular" width="230"><br><sub><b>Celular</b>: layout responsivo em todas as jornadas.</sub></td>
  </tr>
</table>

---

## ✨ Funcionalidades

### Site do cliente

<details open>
<summary><b>🔎 Busca e escolha do veículo</b></summary>

- Busca por **loja de retirada**, data e hora livres (00:00 a 23:30, de 30 em 30 min), com **devolução em outra loja** opcional e taxa exibida antes de reservar.
- **Loja mais próxima** pela localização do navegador (distância em linha reta), com entrada manual quando a localização falha.
- Lista de **unidades específicas** com foto, grupo, características, final da placa e preço. A reserva fica presa à unidade escolhida.
- Unidades de **outras lojas da mesma cidade** aparecem quando a transferência chega a tempo da retirada.
- **Unidade recomendada** destacada com o critério explicado, sem esconder as outras opções.
- Página **Frota** com preços de referência por grupo e filtros (Todos, Carros, Motos e cada grupo). Clicar no modelo leva à busca daquele modelo.
- Página **Lojas** em lista e mapa, com filtro por estado, horário, contato, WhatsApp, instruções de retirada e rota.

</details>

<details>
<summary><b>🧾 Reserva em 5 etapas</b></summary>

1. **Condutores**: o próprio cliente, outra pessoa ou **motorista contratado** da locadora, além de até 2 condutores adicionais. Cada CNH é validada pela matriz de compatibilidade.
2. **Proteções e extras**: quilometragem livre ou com franquia, proteções (nenhuma vem marcada) e acessórios com estoque por loja.
3. **Seus dados**: titular e pagador.
4. **Revisão**: preço discriminado (locação, motorista, proteções, acessórios, descontos e taxas), **cupom**, tolerância de devolução, instruções da loja e **aceite expresso** dos termos.
5. **Pagamento**: Pix, débito ou crédito parcelado. O veículo fica **bloqueado por 15 min** durante o pagamento.

- O **resumo lateral** acompanha todas as etapas, com a caução separada do total.
- O **rascunho** é salvo para retomar depois e as escolhas são revalidadas.
- A reserva só é **confirmada com pagamento aprovado** e gera um código único `FC-XXXXXX`.
- **Planos semanais para motorista de aplicativo**: mínimo de 7 dias, CNH com EAR, primeira semana paga na confirmação e as demais antes de cada semana.

</details>

<details>
<summary><b>👤 Minha conta e pós-venda</b></summary>

- Cadastro com **CPF, passaporte ou RNE/CRNM**. Marketing e newsletter são escolhas separadas e opcionais.
- Login por **e-mail ou CPF**, bloqueio após 5 tentativas erradas por 10 min e **recuperação de senha** por código de uso único.
- **Reservas**: detalhes, comprovante, contrato e recibo simulados.
- **Alteração e prorrogação** com nova cotação e pagamento da diferença.
- **Cancelamento** sem multa até 24 h antes da retirada e com multa de 10% depois, mostrando o reembolso antes do aceite.
- **Check-in online** de reserva confirmada e paga.
- **Avaliação** única por locação encerrada.
- **Contestação** de despesas extras lançadas pela loja.
- **Meus veículos**: locação em andamento, próximas reservas e histórico.
- **Documentos**: envio da CNH (PDF ou imagem) com estado da conferência.
- **Privacidade (LGPD)**: pedidos de acesso, correção, exclusão e revogação de marketing, confirmados com a senha.
- **Mensagens**: caixa simulada com confirmações, lembretes e respostas da loja.
- **Consulta de reserva** pelo código sem login, que mostra só um resumo.

</details>

<details>
<summary><b>💬 Atendimento e conteúdo</b></summary>

- **Chat** com respostas prontas (reserva, cancelamento, documentos) e atalhos para WhatsApp e chamado.
- **Ajuda** com FAQ pesquisável e chamados com protocolo, histórico e anexo.
- Páginas de **serviços**: retirada, carro exato e adicionais.
- **Vídeo de abertura** com som após o toque de entrada, um botão discreto para silenciar e respeito a `prefers-reduced-motion`.
- Seletor de **idioma** (PT, EN, ES), escolha de **cookies** antes de qualquer rastreador e avisos antifraude.

</details>

### Área da empresa

Acesso pelo botão **Empresa**. Há três perfis, e cada um enxerga só as lojas do seu escopo.

| Perfil | O que faz |
|---|---|
| 🧑‍💼 **Gestor** | Tudo, em todas as lojas: painel do empresário, financeiro, cadastros, tarifas, cupons, auditoria e LGPD |
| 🎧 **Atendente** | Reservas assistidas (telefone, WhatsApp, balcão), clientes, chamados, CNH e pedidos de privacidade da sua loja |
| 🔧 **Operador de frota** | Frota, vistoria de retirada e devolução, manutenção, transferências e sinistros. Não vê dados pessoais dos clientes |

<details>
<summary><b>Ver todas as funções administrativas</b></summary>

- **Painel do empresário**: ocupação, veículos indisponíveis, pendências do dia, movimento de hoje, financeiro e lucro do mês, por loja.
- **Reservas**: estados de reserva e de pagamento separados, linha do tempo de eventos, reserva assistida com link de pagamento, cancelamento pela empresa e reembolso total ou parcial sem estorno duplicado.
- **Retirada e devolução**: vistoria com operador, quilometragem, combustível, fotos e aceite do cliente. A devolução encerra a locação mesmo com cobranças pendentes.
- **Despesas, infrações e sinistros** com evidência e condutor responsável. A contestação do cliente é resolvida no painel.
- **Caução** separada do preço (pré-autorização simulada), com modalidade, estado e liberação.
- **Frota**: cadastro de carros e motos com localização, loja responsável, histórico de movimentações e agenda de disponibilidade.
- **Manutenção** por prazo ou quilometragem, que bloqueia a agenda, e **transferências** entre lojas com previsão e status.
- **Motoristas contratados** com habilitação, lojas atendidas e agenda sem conflito.
- **Lojas** com coordenadas, contato, expediente, exceções e instruções de retirada.
- **Tarifas e parâmetros** versionados, com justificativa e responsável, sem alterar reservas já fechadas.
- **Cupons** com regulamento, vigência, grupos e limite de uso. Os cupons não são divulgados no site.
- **Clientes**: conferência manual da CNH e bloqueio ou revisão com motivo.
- **Relatórios** por período, loja e tipo de veículo, com média das avaliações.
- **Auditoria** filtrável de ações sensíveis e **caixa de saída** simulada das mensagens.

</details>

---

## 📏 Regras de negócio

| | Regra |
|---|---|
| **RN01** | Período livre, em qualquer dia e hora, cobrado em períodos de 24 h. Tolerância de devolução (59 min) e antecedência mínima (120 min) são parâmetros. |
| **RN02** | A reserva só é confirmada com pagamento aprovado, condutor elegível e recursos livres no intervalo inteiro. |
| **RN03** | Uma unidade, um motorista ou um acessório nunca tem reservas, locações ou bloqueios sobrepostos. **Isso é garantido por gatilhos no banco.** |
| **RN04** | Proximidade é distância em linha reta; a transferência depende da previsão de chegada e da margem de preparação. |
| **RN05** | A CNH tem que corresponder ao veículo pela matriz versionada: moto exige A (ou AB, AC, AD, AE) e carro exige B ou superior. |
| **RN06** | Contratar motorista não autoriza o cliente sem CNH a dirigir; todo condutor efetivo é conferido. |
| **RN07** | Locação, motorista, caução e despesas posteriores aparecem sempre separados. |
| **RN08** | O protótipo registra só a conferência manual da CNH e não alega consulta oficial. |

---

## 🏗️ Arquitetura

```mermaid
flowchart LR
  subgraph Navegador
    A["figma/<br/>Página inicial"] --- B["claude/<br/>Site do cliente + área da empresa"]
    B --- L[("localStorage<br/>cache e dados<br/>administrativos")]
  end
  subgraph CF["Cloudflare Pages"]
    S["Arquivos estáticos"]
    W["_worker.js<br/>API /api/*"]
    D[("D1 (SQLite)<br/>clientes, reservas,<br/>pagamentos, ocupação")]
  end
  A & B -- "HTML, CSS, JS, mídia" --> S
  B -- "fetch JSON + cookie HttpOnly" --> W
  W --> D
  W -. "mesmas regras de preço<br/>e habilitação" .- N["claude/js/dados.js<br/>nucleo.js<br/>regras-reserva.js"]
```

- **Uma única base de regras.** Catálogo, cálculo de preço e matriz de habilitação ficam em `claude/js/` e rodam no navegador e no servidor. O Worker importa os mesmos arquivos, então a cotação da tela e a do servidor nunca divergem.
- **O servidor é a fonte da verdade.** Contas, sessões, reservas, pagamentos, ocupação, mensagens e pedidos de privacidade ficam no D1. O navegador guarda só uma cópia de cache, apagada ao sair.
- **A área da empresa é híbrida.** Reservas, clientes e pedidos LGPD vêm do servidor. Cadastros administrativos (frota, tarifas, usuários) ficam no navegador, com botão para restaurar a base de demonstração.
- **Sem framework.** HTML, CSS e JavaScript puros. O servidor é ESM empacotado com **esbuild** em um único `_worker.js`.

---

## 🔌 API

Todas as rotas respondem JSON com `Cache-Control: no-store`. Os `POST` exigem `Content-Type: application/json` e mesma origem (proteção CSRF).

<details>
<summary><b>Ver todas as rotas</b></summary>

| Método | Rota | Acesso | Função |
|---|---|---|---|
| `POST` | `/api/cadastro` | público | Cria conta e já inicia a sessão |
| `POST` | `/api/login` | público | Entra com e-mail ou CPF e senha |
| `POST` | `/api/sair` | cliente | Encerra a sessão |
| `POST` | `/api/recuperar` | público | Pede código de recuperação de senha |
| `POST` | `/api/redefinir` | público | Troca a senha com o código |
| `GET` | `/api/ocupacao` | público | Períodos ocupados por veículo (sem dados pessoais) |
| `GET` | `/api/eu` | cliente | Perfil da sessão atual |
| `POST` | `/api/perfil` | cliente | Atualiza dados e preferências |
| `POST` | `/api/senha` | cliente | Troca a senha conferindo a atual |
| `GET` | `/api/mensagens` | cliente | Caixa de mensagens simulada |
| `GET` `POST` | `/api/privacidade` | cliente | Lista e cria pedidos LGPD |
| `GET` `POST` | `/api/reservas` | cliente | Lista e cria reservas |
| `GET` | `/api/reservas/:codigo` | cliente | Detalhe da reserva |
| `POST` | `/api/reservas/:codigo/pagamento` | cliente | Paga no simulador |
| `POST` | `/api/reservas/:codigo/cotar` | cliente | Cota alteração ou prorrogação |
| `POST` | `/api/reservas/:codigo/alterar` · `prorrogar` | cliente | Aplica a alteração aceita |
| `POST` | `/api/reservas/:codigo/cancelar` | cliente | Cancela com reembolso conforme a política |
| `POST` | `/api/reservas/:codigo/checkin` | cliente | Check-in online |
| `POST` | `/api/reservas/:codigo/avaliar` | cliente | Avaliação da locação |
| `POST` | `/api/reservas/:codigo/contestar` | cliente | Contesta uma despesa |
| `POST` | `/api/reservas/:codigo/semana` | cliente | Paga semana do plano de aplicativo |
| `POST` | `/api/empresa/login` · `sair` | empresa | Sessão da área administrativa |
| `GET` | `/api/empresa/reservas` | empresa | Reservas, clientes, LGPD e mensagens do escopo |
| `POST` | `/api/empresa/reservas/:codigo` | empresa | Estado, vistoria, despesas, infrações, caução e reembolsos |
| `POST` | `/api/empresa/privacidade/:protocolo` | empresa | Responde pedido LGPD |

</details>

---

## 🗄️ Banco de dados

O banco é o **Cloudflare D1** (SQLite), com migrações versionadas em [`server/migracoes/`](server/migracoes).

| Tabela | Conteúdo |
|---|---|
| `clientes` | Cadastro, hash PBKDF2 da senha, CNH e preferências |
| `sessoes` · `sessoes_empresa` | Sessões (só o SHA-256 do token) |
| `tentativas` | Bloqueio de login e limite de recuperação |
| `recuperacoes` · `consumos_recuperacao` | Códigos de uso único |
| `reservas` | Reserva, seleção, preço e dados de pós-venda |
| `pagamentos` · `reembolsos` | Movimento financeiro simulado, idempotente por evento |
| `ocupacao` · `ocupacao_acessorios` · `estoque_acessorios` | Agenda de veículos, motoristas e acessórios |
| `cupons_uso` | Uso de cupons |
| `eventos` · `comandos_reserva` | Linha do tempo e controle de concorrência |
| `mensagens` · `pedidos_privacidade` | Caixa simulada e pedidos LGPD |

**Gatilhos no banco** impedem sobreposição de veículo, motorista e estoque de acessórios. Também bloqueiam comandos concorrentes na mesma reserva e o uso duplicado de um código de recuperação.

---

## 📁 Estrutura de pastas

```
mini-mundo/
├── index.html            → redireciona para a página inicial
├── figma/                → página inicial: vídeo, busca, serviços, cidades
│   ├── js/landing.js
│   ├── css/landing.css
│   └── media/            → vídeos do topo
├── claude/               → site do cliente e área da empresa
│   ├── index.html
│   ├── css/              → app.css, painel.css
│   ├── assets/           → fotos dos carros, fontes, logos
│   └── js/
│       ├── dados.js            → catálogo: lojas, frota, tarifas, cupons, parâmetros
│       ├── nucleo.js           → preço, habilitação, agenda, sessão, API (navegador e servidor)
│       ├── regras-reserva.js   → validação de extras e parcelamento
│       ├── layout.js           → roteador por hash, modal, campos
│       ├── paginas.js          → busca, frota, lojas, conta, ajuda, privacidade
│       ├── cliente.js          → reserva em etapas e pagamento
│       ├── integracao.js       → ponte com a API
│       ├── admin*.js · painel*.js → área da empresa
│       └── i18n.js             → PT, EN, ES
├── server/               → API (Cloudflare Worker)
│   ├── worker.mjs        → entrada: /api/* e mídia com Range
│   ├── api.mjs           → roteador, CSRF, cookies, limites
│   ├── contas.mjs        → cadastro, login, sessão, recuperação
│   ├── reservas.mjs      → criação, preço, pagamento, ocupação
│   ├── pos-venda.mjs     → alterar, cancelar, check-in, semanas
│   ├── empresa.mjs       → área da empresa
│   ├── comunicacoes.mjs  → mensagens e LGPD
│   ├── cripto.mjs        → PBKDF2, tokens, SHA-256
│   └── migracoes/        → SQL do D1
├── scripts/
│   ├── pacote.mjs        → monta .dist para publicação
│   └── preparar-base.mjs → contas e reservas de exemplo
├── tests/                → 109 testes (node:test + SQLite em memória)
├── docs/                 → especificações, planos e imagens do README
└── wrangler.toml         → projeto Pages + D1
```

---

## 🚀 Como rodar localmente

**Pré-requisito:** [Node.js](https://nodejs.org) 22 ou superior (os testes usam `node:sqlite`).

```bash
git clone https://github.com/BrunoOAlm/mini-mundo-de-analise-e-projeto-de-sistemas.git
cd mini-mundo-de-analise-e-projeto-de-sistemas
npm install
npm run base:local   # cria o banco local e carrega a base de demonstração
npm run dev          # abre em http://localhost:8788
```

| Comando | O que faz |
|---|---|
| `npm run dev` | Gera `.dist`, aplica migrações pendentes e sobe o site com a API em `localhost:8788`. Preserva os dados locais. |
| `npm run dev:8790` | O mesmo, na porta 8790 |
| `npm run base:local` | ⚠️ **Restaura a base de demonstração** e apaga reservas e contas criadas no banco local |
| `npm run pacote` | Gera só os arquivos de publicação em `.dist` |
| `npm test` | Roda a suíte de testes |

### 🔑 Contas de demonstração

| Tipo | Login | Senha |
|---|---|---|
| Cliente | `ana@exemplo.com` | `Senha@123` |
| Cliente | `bruno@exemplo.com` · `carla@exemplo.com` · `john@exemplo.com` | `Senha@123` |
| Empresa | e-mails `@fallscar` (gestor, atendente, frota) | combinada com a equipe |

Na tela de login, o botão **"Usar conta de demonstração (Ana)"** preenche tudo.

---

## 🧪 Testes

```bash
npm test
```

São **109 testes** com `node:test` e um D1 simulado em SQLite na memória, sem rede e sem banco externo. Eles cobrem:

- **Contas:** cadastro, login, bloqueio por tentativas, recuperação de senha e revogação de sessão.
- **Reservas:** criação, preço calculado no servidor, cupons, CNH, planos semanais e disputa pelo último acessório.
- **Pagamento:** idempotência por evento, aprovação tardia, recusa e corrida entre pagamentos.
- **Pós-venda:** alteração, prorrogação, cancelamento com reembolso único, check-in e avaliação.
- **Área da empresa:** sessão, escopo por loja, perfis e revogação.
- **API:** CSRF, cookies, erros sem detalhes internos e `Range` do vídeo.
- **Segurança:** as regressões da auditoria em [`tests/seguranca-auditoria.test.mjs`](tests/seguranca-auditoria.test.mjs).

---

## ☁️ Publicação

O site roda no **Cloudflare Pages** com Functions em modo avançado (`_worker.js`) e banco **D1**.

```bash
npm run pacote
npx wrangler d1 migrations apply fallscar --remote          # só quando houver migração nova
npx wrangler pages deploy .dist --project-name faeterj --branch fallscar
```

O pacote publica apenas o site (`index.html`, `figma/`, `claude/`, `img/`), o `_worker.js` empacotado e um `_routes.json`. Só `/api/*` e `/figma/media/*` passam pelo Worker. Testes, documentação, servidor-fonte e scripts ficam de fora.

---

## 🔒 Segurança

O projeto passou por uma **auditoria de segurança completa** (30/11/2026) com reconhecimento, caça em ondas, críticos de cobertura e verificação independente de cada achado. As correções estão no commit `d9b7631`, com testes de regressão.

**Proteções do sistema**

- **Senhas** com PBKDF2-SHA256 e sal aleatório; sessões com token aleatório de 32 bytes, guardado só como hash.
- **Cookies** `HttpOnly`, `Secure` e `SameSite=Lax`, e proteção CSRF em todos os `POST`.
- **SQL** 100% parametrizado.
- **Reservas** sempre vinculadas ao cliente da sessão. O preço é recalculado no servidor e o valor enviado pelo navegador nunca é usado.
- **Gatilhos** no banco contra reserva duplicada, estoque estourado e comandos concorrentes.
- **Perfis e escopo** por loja conferidos no servidor; o operador de frota não recebe dados pessoais.
- **Ao sair**, as cópias de dados vindas do servidor são apagadas do navegador.

**Pendente:** o login da área da empresa ainda compara a senha com um hash simples do arquivo de demonstração. Antes de qualquer uso real, a credencial deve ir para um segredo do servidor com PBKDF2.

---

## 🎭 O que é simulado

Este é um **protótipo acadêmico**. Para não depender de serviços pagos ou dados reais:

| Item | Como funciona aqui |
|---|---|
| 💳 Pagamento | Simulador com quatro resultados: aprovado, recusado, pendente e aprovação tardia. Nenhum dado de cartão é guardado. |
| ✉️ E-mail e WhatsApp | Caixa de saída simulada dentro do site |
| 🪪 CNH | Conferência manual simulada, sem consulta oficial |
| 📄 Contrato e recibo | Gerados na tela, sem validade fiscal |
| 🔐 Caução | Pré-autorização simulada |
| 🗂️ Cadastros da empresa | Frota, tarifas e usuários ficam no navegador, com botão para restaurar a base |

As políticas de caução, proteção e cancelamento são **parâmetros de demonstração** até a definição das condições finais com o professor.

---

## ✅ Requisitos atendidos

O documento de requisitos completo, com casos de uso, está no [Google Docs](https://docs.google.com/document/d/1wHLhhkoZ2NcWfFPoNp6nM3j4UZhHNJzH7pnszfGDqw4/edit).

| Área | Requisitos |
|---|---|
| Frota, lojas e disponibilidade | RF01–RF03, RF08, RF09, RF12, RF15, RF38, RF54, RF55, RF64, RF65, RF71, RF93, RF94 |
| Busca e reserva | RF05, RF10, RF13, RF14, RF16–RF19, RF34–RF37, RF39–RF44, RF49, RF50, RF91 |
| Motorista e condutores | RF04, RF21, RF63, RF73, RF75–RF77 |
| Pagamento | RF45–RF47, RF78–RF82, RF84 |
| Conta e pós-venda | RF20, RF22–RF25, RF29, RF52, RF53, RF60, RF69, RF88, RF92, RF95, RF96 |
| Atendimento e comunicação | RF06, RF07, RF57–RF59, RF61, RF68, RF83, RF85, RF97, RF98 |
| Área da empresa | RF11, RF26–RF28, RF30–RF32, RF56, RF66, RF67, RF70, RF72, RF74, RF86, RF87, RF90 |
| Privacidade | RF89, RNF05, RNF12 |
| Não funcionais | RNF01–RNF28: HTTPS, PBKDF2, responsivo, acessibilidade, 3 idiomas, `no-store`, validação no servidor, confirmação atômica, versão de tarifa na reserva |

O relatório [`Verificacao_correcao_29_11.md`](Verificacao_correcao_29_11.md) registra, achado por achado, o que foi conferido no navegador e nos testes.

---

<div align="center">

Feito para a disciplina de **Análise e Projeto de Sistemas** · 2026

**Falls Car** · *Vá além do destino.*

</div>
