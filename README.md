# ComprasTech: lista de mercado na web

Desenvolvido por **Robson Silva** · Rob Tech

É um site de lista de compras: cada pessoa cria a própria conta e tem as próprias listas. Dá pra dividir uma lista com a família e todo mundo vê na hora o que já foi pego. O site soma o preço do carrinho e guarda o histórico do que você gastou.

Funciona no navegador do celular e do computador. No celular você pode "instalar" o site na tela de início e ele abre como se fosse um aplicativo.

## O que ele faz

- **Conta própria:** cada pessoa entra com e-mail e senha.
- **Várias listas:** Mercado, Farmácia, Churrasco... É só tocar no nome da lista, lá em cima. Cada lista ganha um ícone pelo nome (🛒 Mercado, 💊 Farmácia, 🍖 Churrasco), e dá pra escolher outro em Minhas listas.
- **Compartilhar:** cada lista tem um código de 6 letras. Quem entra com esse código vê e marca os mesmos itens, ao vivo.
- **Preço e total:** você digita o preço de cada item e a etiqueta amarela soma o que já está no carrinho.
- **Deslizar e arrastar:** deslize um item para a direita para marcar e para a esquerda para apagar. Também dá pra desfazer. Pra mudar a ordem, segure os pontinhos e arraste.
- **Corredores:** o site adivinha o corredor de cada item (Hortifrúti, Açougue, Limpeza...) e agrupa a lista por eles.
- **Frequentes:** os produtos que você sempre compra ficam guardados com foto, marca e o último preço que você pagou. Um toque coloca o produto na lista.
- **Pagamento e limite:** cada lista pode ter uma forma de pagamento (vale-alimentação, crédito, débito, Pix, dinheiro…) e um limite. A barra no topo mostra quanto ainda cabe e avisa ao chegar em 80% e ao passar do limite. Os cartões ficam guardados em "Meus cartões", com limite por mês. Rode o `supabase/pagamento.sql` depois do `schema.sql`.
- **Dividir a conta:** informe o total e quantas pessoas, e marque de quem é cada item que não é de todos (uma cerveja, um doce). O site calcula quanto cada um paga, sem perder centavo, e manda a divisão pelo WhatsApp. Funciona na lista e em cada compra do histórico.
- **Ler cupom fiscal:** tire foto do cupom e a IA lê os itens e preços; numa tela de conferência você liga cada item à lista, e o app preenche os preços e marca como pegos. Precisa da variável `ANTHROPIC_API_KEY` na Vercel (chave criada em console.anthropic.com).
- **Histórico:** em "Finalizar compra" o total fica salvo. A aba Histórico mostra quanto você gastou em cada mês, a média por compra e o que entrou em cada uma.
- **Administração:** quem é administrador ganha a aba **Admin**, com os números do site, os novos usuários por dia e a lista de todos os usuários e listas. Dali dá pra bloquear ou apagar contas e abrir a lista de qualquer pessoa. Pra criar a área de administração, rode o `supabase/admin.sql` depois do `schema.sql`. O começo do arquivo mostra como tornar alguém administrador.

## Arquivos

```
index.html            a página (estrutura das telas)
css/style.css         as cores, letras e o jeito de cada parte
js/config.js          onde você cola os dados do seu Supabase
js/dados.js           conversa com o banco de dados (ou com o navegador, no modo demonstração)
js/app.js             o aplicativo: telas, botões, deslizar, arrastar, fotos
supabase/schema.sql   cria as tabelas e as regras de segurança no Supabase
supabase/admin.sql    cria a área de administração (rodar depois do schema.sql)
supabase/pagamento.sql  cria o limite e a forma de pagamento (rodar depois do schema.sql)
manifest.webmanifest  permite instalar na tela de início
icons/                ícones do app
```

Não tem nada pra instalar nem compilar: são arquivos HTML, CSS e JavaScript puros.

---

## Passo 1: testar no computador (modo demonstração)

Enquanto o `js/config.js` não estiver preenchido, o site roda em **modo demonstração**. Nesse modo tudo fica guardado no navegador e qualquer e-mail e senha servem.

Abrir o `index.html` com dois cliques **não funciona**, porque o navegador bloqueia os arquivos JavaScript. Ele precisa de um servidor local, e há dois jeitos fáceis:

- **VS Code:** instale a extensão **Live Server**, clique com o botão direito no `index.html` e escolha "Open with Live Server".
- **Terminal:** se você tiver Python, rode isto dentro da pasta e abra `http://localhost:8000`:
  ```
  python -m http.server 8000
  ```

## Passo 2: criar o banco de dados (Supabase, grátis)

1. Crie uma conta em **supabase.com** e clique em **New project**. Escolha a região **South America (São Paulo)** e anote a senha do banco.
2. No menu da esquerda, abra **SQL Editor**, clique em **New query**, cole **todo** o conteúdo de `supabase/schema.sql` e clique em **Run**. Deve aparecer "Success".
3. Vá em **Authentication → Sign In / Providers → Email** e confira que está ligado.
   - Pra testar mais rápido, você pode desligar **Confirm email**. Assim a conta funciona na hora, sem precisar abrir o e-mail.
   - O plano grátis manda poucos e-mails por hora. Antes de abrir o site para muita gente, configure um SMTP próprio (Authentication → Emails → SMTP).
4. Vá em **Project Settings → API** e copie dois valores:
   - **Project URL**
   - **anon public** (em "Project API keys")
5. Cole os dois no arquivo `js/config.js`:
   ```js
   export const SUPABASE_URL = 'https://xxxxxxxx.supabase.co';
   export const SUPABASE_ANON_KEY = 'eyJhbGciOi...';
   ```
   A chave **anon** pode ficar no site sem problema, porque quem protege os dados são as regras de segurança do `schema.sql`. Nunca coloque a chave **service_role** no site.

Recarregue a página. O aviso de demonstração some e agora as contas são de verdade.

## Passo 3: colocar no ar (Vercel, grátis)

1. Crie uma conta no **github.com** e um repositório novo (por exemplo `compras`). Envie todos os arquivos desta pasta para ele. Dá pra arrastar os arquivos pela página do GitHub em "Add file → Upload files".
2. Crie uma conta na **vercel.com** usando o GitHub. Clique em **Add New → Project**, escolha o repositório e clique em **Deploy**. Não precisa mudar nenhuma configuração.
3. A Vercel vai te dar um endereço, tipo `compras-seunome.vercel.app`.
4. Volte no Supabase em **Authentication → URL Configuration** e coloque esse endereço em **Site URL**. Assim o link de confirmação de e-mail leva de volta pro seu site.

Daqui pra frente, cada arquivo que você muda no GitHub faz a Vercel atualizar o site sozinha.

Outra opção, sem GitHub: entre em **app.netlify.com/drop** e arraste a pasta inteira.

## Passo 4: usar como aplicativo no celular

- **iPhone:** abra o site no **Safari**, toque em **Compartilhar** e depois em **Adicionar à Tela de Início**.
- **Android:** abra no Chrome, toque no menu **⋮** e depois em **Adicionar à tela inicial**.

---

## Ativar a leitura de cupom fiscal

1. Em **console.anthropic.com**, crie a conta, coloque créditos em **Billing** e crie uma chave em **API Keys**.
2. Na Vercel, abra o projeto e vá em **Settings → Environment Variables**. Adicione `ANTHROPIC_API_KEY` com a chave e salve.
3. Em **Deployments**, abra o último e toque em **Redeploy**.

Sem a chave, o botão continua aparecendo, mas avisa que a leitura ainda não foi ativada.

**Travas de custo** (`supabase/cupom.sql`): cada pessoa lê no máximo 5 cupons por dia e 40 por mês, e o site inteiro no máximo 200 por dia. Só quem confirmou o e-mail pode usar, e toda tentativa conta, mesmo se a foto não der certo. O administrador muda os limites ou desliga tudo na aba Admin. Pra garantia final, ponha também um limite de gasto mensal no console da Anthropic (Settings → Limits).

## Saber se o site caiu

O endereço `/api/status` (por exemplo `https://comprastech.vercel.app/api/status`) testa o site e o banco de dados.
Quando está tudo bem, ele responde `"status": "online"`; se o banco não responder, ele devolve o erro 503.

Cadastre esse endereço num serviço de monitoramento grátis, como o Better Stack (betterstack.com), pra receber um aviso por e-mail ou no app do celular quando o site cair.
Como o monitor consulta o banco a cada poucos minutos, isso também evita que o Supabase grátis pause o projeto por falta de uso.
A aba Admin mostra o mesmo teste no topo.

## Como as partes conversam

1. O `app.js` desenha as telas e reage aos toques.
2. Quando precisa ler ou salvar alguma coisa, ele chama o `dados.js` (por exemplo `dados.criarItem(...)`).
3. O `dados.js` manda o pedido pro Supabase, que guarda no banco **Postgres**.
4. As regras de segurança (RLS) do banco garantem que cada pessoa só vê as próprias listas e as que dividiram com ela.
5. Quando alguém marca um item, o Supabase **Realtime** avisa os outros celulares que estão com a mesma lista aberta.

## Ideias para as próximas versões

- Reconhecer o produto pela foto com IA (usando uma Edge Function do Supabase).
- Ler o código de barras com a câmera.
- Comparar o preço de um produto entre compras ("o leite subiu 8%").
- Avisar quando um frequente está acabando, pelo tempo desde a última compra.
