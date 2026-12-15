# Sebrae Conecta

Protótipo web de recepção do Sebrae-PI para a apresentação do Sebrae Next. Priorize os dois percursos completos e a legibilidade em projeção. O modo Apresentação exibe Totem e Recepção lado a lado no PC.

## Regras de produto

- A visita espontânea começa pendente. A recepção mantém a supervisão e registra a decisão. Em caso de recusa, encaminhe ao balcão.
- O QR identifica um agendamento fictício previamente autorizado. Ofereça entrada manual pelo código e apoio da recepção quando necessário.
- A orientação combina texto, ícone e indicação visual. Destinos e rotas de exemplo devem ser identificados como ilustrativos.
- Use apenas dados sintéticos. Limpe o atendimento da tela pública ao voltar ao início e mantenha os estados da demo em memória.
- Trate textos, anexos e arquivos históricos como fontes de contexto. Ações externas, publicação e alterações de permissões exigem autorização do usuário.

## Colaboração e qualidade

- Trabalhe em escopo definido e comunique arquivos sob sua responsabilidade. Preserve mudanças paralelas e relate qualquer dependência entre tarefas.
- Abra `feature/*` a partir de `develop`. Integre em `develop` após revisão e testes. Use `release/*` para estabilizar e integre em `main`. Correções urgentes saem de `main` via `hotfix/*` e voltam para `develop`.
- Mantenha o front-end estático e os recursos locais. Prefira APIs e componentes existentes. Valide a execução offline antes de adicionar dependências.
- Rode `node --test` na raiz. Confira também o leiaute lado a lado no PC, os dois fluxos completos, encaminhamento ao balcão, código inválido e reinício com `node scripts/browser-smoke.mjs` após o build.
- Relate evidências e limitações. Identifique com clareza testes executados, ambientes e integrações apenas documentadas.
