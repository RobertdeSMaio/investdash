# InvestDash — Frontend

React + Vite + TypeScript + TailwindCSS v4

## Setup

```bash
npm install
cp .env.example .env
npm run dev
```

## Funcionalidades

- **Carteira** — adicione Ações BR, FIIs, ETFs, Stocks EUA e Renda Fixa com ticker, quantidade, preço médio e total aportado
- **Cotações** — brapi.dev via backend (`/api/market/quote`, que guarda o token), uma requisição por ticker com cache de 60s; câmbio PTAX do Banco Central para converter Stocks EUA
- **Acompanhamento** — desempenho da carteira vs CDI (base 100, períodos 1M/3M/6M/1A), evolução diária registrada do patrimônio, destaques do dia e rastreio por ativo
- **Análise** — alocação por classe, peso por ativo, concentração, nota de diversificação, comparação com o perfil e pontos de atenção
- **Sugestões** — assistente por regras (sem IA externa): questionário de perfil, resumo, diversificação, rebalanceamento e plano de aporte por classe; conteúdo educativo
- **Gastos** — renda por trabalho (vários CLT/PJ) e extras, contas parceladas com data de término, adiantamentos (parcelas do fim ou valor, com desconto), gastos fixos e avulsos, aportes, patrimônio líquido (carteira + reserva − dívidas), importação da carteira colando a tabela do Investidor10, painel com diagnóstico e projeção de 12 meses, e simulador de quitação; exporta planilha CSV e backup JSON
- **Juros Simples** — calculadora com período em meses ou anos + aportes mensais/anuais
- **Juros Compostos** — calculadora com período em meses ou anos + aportes mensais/anuais
- **Tema claro/escuro** — alternável pelo ícone ☀️/🌙 no navbar
- **Auth completo** — login, registro, confirmação de e-mail, reset de senha

## Como os cálculos funcionam

Toda a matemática fica em `src/utils/interest.ts` e é simulada mês a mês (a mesma fonte alimenta cards, gráficos, tabela e comparação):

- **Taxa** — vale na unidade do período: "Meses" → % ao mês; "Anos" → % ao ano. Taxa anual vira mensal por equivalência `(1+r)^(1/12)−1` nos compostos e por proporcionalidade `r/12` nos simples.
- **Juros compostos** — incidem sobre o saldo acumulado (principal + aportes + juros).
- **Juros simples** — incidem só sobre o capital aportado (principal + aportes), nunca sobre juros passados.
- **Aportes** — entram no final do mês (mensal) ou no final de cada 12º mês (anual) e passam a render a partir do mês seguinte.

### Controle de gastos

As contas ficam em `src/utils/finance.ts` e as sugestões (por regras) em `src/utils/financeTips.ts`.

- **Término** — mês da última parcela em aberto. O adiantamento abate as parcelas de trás para frente.
- **Financiamento (Price)** — parte do saldo devedor informado pelo banco. Juros do mês = saldo × taxa anual ÷ 12; a diferença entre a parcela paga e a calculada é tratada como seguros e taxas. Amortização extra reduz o prazo. A dívida e o patrimônio usam o saldo, não a soma das parcelas.
- **Desconto** — diferença entre o valor cheio abatido e o valor pago. A estimativa usa `parcela / (1 + i)^n`, com `n` meses de antecedência.
- **Aportes** — saem da sobra do mês, mas não contam como gasto. O diagnóstico usa a sobra antes deles.
- **Patrimônio líquido** — valor atual da carteira + reserva − parcelas em aberto. A projeção de 12 meses usa só aportes e parcelas já lançados, sem rendimento.
- **Importar carteira** — `src/utils/walletImport.ts` lê a tabela colada (precisa do cabeçalho com quantidade e preço médio). Renda fixa, Tesouro e cripto não são lidos.
- **Família** — duas pessoas, por convite que precisa ser aceito (`/api/family`). O servidor entrega ao outro só gastos e contas; a renda, só se a pessoa marcar. Investimentos, aportes e reserva não saem da conta. Só aceita convite quem confirmou o e-mail.
- **Ordem do deploy** — publique o backend antes do front: a versão antiga dele descarta os aportes sem avisar.
- **Onde fica salvo** — na conta (`/api/finance`), com cópia no navegador. Se o backend estiver fora do ar, a alteração fica local e é enviada depois. Se outro aparelho gravou antes, o app pergunta qual versão manter.

## Segurança

- **Sessão** — access token só em memória; refresh token em `sessionStorage` (a sessão termina ao fechar a aba). Logout automático após 30 min de inatividade. Ao sair, a sessão é encerrada no servidor na hora e a cópia dos gastos some do navegador (exceto o que ainda não foi enviado).
- **Domínios permitidos** — a CSP em `vercel.json` só libera conexões para o próprio site, `investdash-back.vercel.app` e `api.bcb.gov.br`. Qualquer outro domínio é bloqueado pelo navegador. Ao trocar o backend de domínio, atualize o `connect-src`.
- **Cabeçalhos** — HSTS, anti-iframe (clickjacking), `nosniff`, `Referrer-Policy: no-referrer` e `Permissions-Policy` restritiva.
- **Segredos** — variáveis `VITE_*` são públicas (vão no JavaScript). Nunca coloque tokens nelas; segredos ficam no backend.
- **Links por e-mail** — tokens de confirmação e redefinição de senha são removidos da URL logo após a leitura.
