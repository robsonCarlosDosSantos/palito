# Ferramenta web (`apps/web`)

## Papel

1. **Criar personagens** e exportar o `character.json` que o jogo usa.
2. **Pré-visualizar animações** com qualquer combinação de peças.
3. **Ser a bancada de quem cria peças**: carregar uma peça local e ver como ela fica em todas as animações antes de abrir PR.

Ela **não** gera os PNGs finais do jogo, porque o Godot faz o próprio baking. Mesmo assim, exporta PNG e SVG para divulgação e testes.

## Stack

- Vite + TypeScript `strict` + **lit** (componentes leves) ou TS puro. Não use React/Vue sem necessidade.
- Importa `@palito/core` e `assets/dist/catalog.json`. Em desenvolvimento, o Vite observa `assets/src` e roda o build do catálogo de novo.
- Estado em um único store (objeto observável simples) e persistência em `localStorage` (`palito.web.v1`).
- i18n: `src/i18n/pt-BR.json` (padrão) e `en.json`. O idioma inicial segue o navegador e pode ser trocado no cabeçalho.
- O plugin `palito-catalog` (`vite.config.ts`) roda `npm run build:catalog` ao iniciar e a cada mudança em `assets/src`; erros de catálogo aparecem no overlay do Vite.
- Acessórios ficam no array em ordem alfabética de id ao serem ligados (a ordem decide quem fica por cima no mesmo slot).

## Telas

### Criador (padrão)

- Palco grande com o personagem animado (`requestAnimationFrame`, ~30 fps). O SVG é gerado por `core.renderCharacter` a cada quadro.
- Seletor de animação (todas as do catálogo para a vista) e controles **pausar**, **quadro anterior/próximo**, **velocidade 0,25×–2×** e **fantasma** (onion skin: quadros vizinhos a 25%).
- Painel com abas por categoria. Cada opção mostra uma miniatura renderizada com o personagem atual. Para cores, a paleta do catálogo mais um seletor livre.
- Botões **Sortear**, **Desfazer/Refazer** (Ctrl+Z / Ctrl+Shift+Z) e **Salvar no elenco**.
- Elenco: lista de personagens salvos e exemplos (`assets/src/examples/*.json`).

### Exportar

- `character.json`: copiar ou baixar.
- SVG de um quadro, com camadas nomeadas (`ids: true`).
- Folha PNG: mesmo layout de `RENDERING_SPEC.md` §8, rasterizado no navegador via `<canvas>`. Avise que ela pode diferir alguns pixels da folha gerada pelo Godot.
- Créditos: CSV ou TXT só das peças usadas.

### Autoria de peças (Fase 4.2, ainda não implementada)

- O usuário arrasta uma pasta (ou `def.json` + `.svg`), ou usa a File System Access API quando disponível.
- Roda **o mesmo validador e sanitizador** do build (exportados de `tools/` como módulo compartilhado `packages/validate`). Os erros aparecem com linha e motivo.
- Pré-visualização em grade: a peça nova × todas as animações × 8 quadros, sobre 3 personagens de teste.
- Mostra o corpo-fantasma e as linhas de referência (topo da cabeça y 32, linha dos olhos y 80, pés y 296).
- Botão "Baixar template" com os SVGs de `tools/templates/` para cada tipo de peça.

## Compartilhar

URL com hash `#c=<base64url do JSON canônico>`. Abrir o link carrega o personagem.

## Critérios de qualidade

- Funciona em 360 px de largura (painel abaixo do palco).
- Controles com área de toque de 44 px e foco visível.
- A animação respeita `prefers-reduced-motion`: fica parada no quadro 0, com navegação manual.
- Sem requisições de rede além dos próprios arquivos (deploy estático, por exemplo no GitHub Pages).
