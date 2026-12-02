# Prospecção: negócios sem site

Você digita um nicho e uma região ("dentistas" em "Salvador, BA"). O site busca no Google Maps, mostra primeiro quem **não tem site** (ou só tem Instagram/Facebook) e abre o WhatsApp do negócio com a sua mensagem já preenchida.

## O que ele faz

- Busca na **Google Places API** oficial: nome, endereço, telefone, site, nota e número de avaliações.
- Separa os negócios em **sem site**, **só rede social** (Instagram, Facebook, Linktree, iFood…) e **tem site**.
- Monta a **mensagem com variáveis**: `{saudacao}`, `{nome}`, `{nicho}`, `{regiao}`, `{nota}`, `{avaliacoes}`.
- Tem o botão **Abrir no WhatsApp** (`wa.me`), que marca o negócio como contatado sozinho.
- Filtra por nota mínima, número mínimo de avaliações, só celular e "esconder quem já contatei".
- Marca telefones **fixos** (podem ter WhatsApp Business, mas é menos comum).
- Protege o acesso com uma **senha** e limita as buscas por IP para ninguém gastar seus créditos.

## Rodar no seu computador

Precisa do [Node.js](https://nodejs.org) 22 ou mais novo. Não há dependências para instalar.

```powershell
npm start
```

Abra http://localhost:3000. Sem chave do Google, o site roda em **modo demonstração**, com dados falsos e telefones com DDD 00, que não abrem conversa com ninguém.

## Pegar a chave do Google

1. Entre em https://console.cloud.google.com e crie um projeto.
2. Ative o faturamento. O Google exige cartão, mas dá uma cota gratuita todo mês.
3. Em **APIs e serviços → Biblioteca**, ative a **Places API (New)**.
4. Em **APIs e serviços → Credenciais**, crie uma **chave de API**.
5. Restrinja a chave: em *Restrições de API*, deixe só a "Places API (New)".
6. Em **Faturamento → Orçamentos e alertas**, crie um alerta (ex.: R$ 50) para não ter surpresa.
7. Copie `.env.example` para `.env` e preencha:

```
GOOGLE_PLACES_API_KEY=sua-chave
APP_PASSWORD=uma-senha-forte
```

### Quanto custa

Cada busca (e cada "carregar mais") é **1 requisição** que traz até 20 negócios. Como pedimos telefone, site e nota, ela cai na faixa **Text Search Enterprise** do Google. O Google dá uma quantidade gratuita por mês e cobra o que passar disso. Os valores mudam, então confira em https://developers.google.com/maps/billing-and-pricing/pricing. O Google devolve **no máximo 60 resultados** (3 páginas) por busca. Para ver mais negócios, refine pela região: "dentistas" em "Pituba, Salvador", depois em "Barra, Salvador" e assim por diante.

## Colocar online (Vercel)

1. Suba esta pasta para um repositório **privado** no GitHub. O `.env` **não vai junto**, porque está no `.gitignore`.
2. Em https://vercel.com, clique em **Add New → Project** e importe o repositório.
3. Deixe **Framework Preset** como **Other** e não mude os comandos: o `vercel.json` já diz que o site está em `public/` e a API em `api/`.
4. Em **Environment Variables**, adicione `APP_PASSWORD`. A `GOOGLE_PLACES_API_KEY` é opcional: sem ela, o app usa só os nichos coletados em `data/base.json`.
5. Clique em **Deploy** e passe o link e a senha para quem vai usar.

> Online, **sempre** defina `APP_PASSWORD`. Sem ela, qualquer pessoa que achar o link vê a sua base de contatos (e, com a chave do Google, faz buscas na sua conta).

Localmente continua igual: `npm start`. O coletor do Google Maps (`/api/import`) só funciona no seu computador.

## Bom saber

- **"Já contatados" ficam salvos no navegador** de cada pessoa (localStorage). Se duas pessoas da equipe prospectam a mesma região, uma não vê os contatos da outra. Para compartilhar, o próximo passo seria um banco de dados com login por usuário.
- O botão abre **uma conversa por vez** e você envia manualmente. Mantenha assim: disparar mensagens em massa para quem nunca falou com você é o jeito mais rápido de ter o número **banido pelo WhatsApp**. Também esbarra na LGPD, que exige base legal (como legítimo interesse) para contato comercial, e o negócio precisa poder dizer "não quero mais contato".
- Mensagens personalizadas, poucas por dia e com um motivo real ("vi que vocês não têm site") funcionam melhor e arriscam menos.

## Estrutura

```
servidor.js      servidor local: arquivos do site, /api/config, /api/search (senha + limite)
lib/places.js    chamada à Google Places API, telefone → WhatsApp, classificação do site
lib/demo.js      dados falsos do modo demonstração
public/          o site (HTML, CSS, JS, sem framework)
public/ui/       seletor de nichos (lista em niches.js), seletor neon, cursor e efeitos
.env.example     variáveis de ambiente
```
