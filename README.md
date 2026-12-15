# Sebrae Conecta

Demo do Sebrae Next para apresentar a chegada, a triagem e a orientação de visitantes no Sebrae-PI. Há dois percursos e um painel da recepção que altera o estado das visitas na mesma sessão. O conteúdo da demonstração usa nomes fictícios e trajetos ilustrativos.

## Abrir e testar

Abra o HTML portátil `Sebrae-Conecta.html` no navegador do PC. A aba **Apresentação** abre com Totem e Recepção lado a lado em telas largas. As abas **Totem** e **Recepção** mostram cada área em uma tela individual e compartilham a mesma sessão. Em telas estreitas, as duas áreas aparecem uma abaixo da outra.

Para desenvolver, use Node.js 24 a partir da raiz do repositório. O projeto roda sem instalação de pacotes.

```sh
node --test
node scripts/verify-site.mjs
node scripts/build-demo.mjs
node scripts/browser-smoke.mjs
node scripts/serve.mjs
```

Abra `http://127.0.0.1:4173` para testar a versão empacotada. A compilação padrão escreve `dist/index.html`. Use `node scripts/build-demo.mjs ../Sebrae-Conecta.html` para atualizar o HTML portátil ao lado do repositório. O teste de interface usa Edge no Windows ou Chromium. Defina `SEBRAE_BROWSER` para escolher outro executável compatível.

## Ensaio

1. No **Totem**, inicie uma visita **Sem agendamento**. Informe um nome fictício, escolha um destino e envie. A tela deve indicar que a recepção precisa decidir.
2. Na Recepção, à direita, localize o visitante e autorize. O Totem mostra o destino, a sala e os passos da rota. Registre a entrada e a saída no painel.
3. Volte ao início e abra **Com agendamento**. Na Recepção, expanda **Convite da visita agendada** para mostrar o QR e use `SC-2026`. Um leitor que envia texto ao teclado também pode preencher esse campo. O convite simula um agendamento pré-autorizado e o check-in fica registrado no painel.
4. No ensaio, teste também o encaminhamento ao balcão, o código incorreto, a reutilização do convite, o botão de ajuda e o reinício da sessão. Confira a legibilidade no tamanho de janela e na projeção usados no PC da apresentação.
5. Para a versão em vídeo, grave os dois percursos completos usando os mesmos passos e guardando uma cópia local com a apresentação. O roteiro leva até dois minutos para cada percurso, deixando espaço para a explicação e o encerramento dentro dos dez minutos.

A leitura por câmera depende de integração futura. A demo aceita QR por leitor que atua como teclado e aceita o código por digitação. As duas telas compartilham estado em memória na mesma página. Recarregar inicia outra sessão.

## Git e publicação

- `main` guarda a versão liberada. `develop` recebe a integração.
- `feature/*` parte de `develop` e retorna para revisão e teste. `release/*` estabiliza uma entrega e volta para `main` e `develop`. `hotfix/*` parte de `main` e retorna às duas linhas.
- O `AGENTS.md` documenta decisões de produto, limites de atuação da IA e verificações esperadas.
- O workflow do GitHub Actions valida testes e empacotamento. Para ativar o deploy, conecte a um repositório autorizado, selecione **GitHub Actions** como origem em **Settings → Pages** e configure a variável de repositório `DEPLOY_PAGES=true`. Quando o CI passar na `main`, o workflow publica o HTML empacotado no Pages.
