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
- **Vista** (**De lado** ou **De frente**): vale para o palco, as miniaturas, o SVG e a folha PNG (`<nome>_front_sheet.png`), e fica no `localStorage`. O elenco continua de lado.
- Seletor de animação (todas as do catálogo para a vista) e controles **pausar**, **quadro anterior/próximo**, **velocidade 0,25×–2×** e **fantasma** (onion skin: quadros vizinhos a 25%).
- **Visual** (`src/pixels.ts`): **Vetor**, **Pixel art**, **16 cores** ou **4 tons** (`PIXEL_ART.md`). Vale também para a prévia de Cenários e fica no `localStorage`. Em pixel art, os quadros da animação são convertidos de uma vez a 89 px e ampliados por um número inteiro; uma linha diz quais valores usar no Godot. Miniaturas e elenco continuam em vetor.
- Painel com abas por categoria, a primeira é **Tipo** (`species`). A aba Pele soma aos tons de gente os do conjunto em uso (`ASSET_FORMAT.md` §Tipos de personagem). A aba **Corpo** troca o tipo de corpo (`body`). A aba **Cores** aplica um conjunto pronto (`color_sets`) a todas as roupas. A aba **Na mão** (`item`) tem os itens que o personagem segura; o Sortear põe um em cada cinco personagens. Cada opção mostra uma miniatura renderizada com o personagem atual. Para cores, a paleta do catálogo mais um seletor livre.
- Botões **Sortear**, **Desfazer/Refazer** (Ctrl+Z / Ctrl+Shift+Z) e **Salvar no elenco**.
- Elenco: lista de personagens salvos e exemplos (`assets/src/examples/*.json`).

### Exportar

- `character.json`: copiar ou baixar.
- SVG de um quadro, com camadas nomeadas (`ids: true`).
- Folha PNG: mesmo layout de `RENDERING_SPEC.md` §8, rasterizado no navegador via `<canvas>`. Avise que ela pode diferir alguns pixels da folha gerada pelo Godot. Em pixel art, sai como `<nome>_pixel_sheet.png`, no tamanho da arte (89 px por padrão).
- Créditos: CSV ou TXT só das peças usadas.

### Cenários (`src/stages.ts`, link "Cenários" no cabeçalho ou `#cenarios`)

- Tema, hora do dia (botões), semente com **Sortear semente** (1 a 999999) e nome. A escolha fica no `localStorage` (`palito.stage`).
- Prévia 1920×720 em escala: cada camada é uma imagem SVG repetida na horizontal e deslocada conforme o `scroll` dela (`STAGES.md` §Camadas). O personagem atual anda na calçada (`walk`). **Parar câmera** mostra o `idle`; com `prefers-reduced-motion` a prévia começa parada.
- Em pixel art, as 5 camadas são convertidas uma por vez a 360 px e desenhadas com o personagem num `<canvas>` só, na resolução da arte.
- **Copiar stage.json** e **Baixar stage.json** (`<nome>.stage.json`, ou `<tema>_<hora>_<semente>.stage.json` sem nome).

### Objetos (`src/props.ts`, link "Objetos" no cabeçalho ou `#objetos`)

- Grade com os 21 tipos desenhados com a semente atual; semente, **Sortear objetos** e **Luz acesa** (só nos tipos com luz).
- Prévia do objeto ao lado do personagem atual, na mesma escala e no visual escolhido (vetor ou pixel art). **Mostrar colisão** desenha a caixa dos sólidos.
- Copiar ou baixar o `prop.json` (`PROPS.md`). A escolha fica no `localStorage` (`palito.prop`).

### Criaturas (`src/creatures.ts`, link "Criaturas" no cabeçalho ou `#criaturas`)

- Grade com os 6 tipos desenhados com a semente atual; semente e **Sortear criaturas**.
- Prévia animada ao lado do personagem atual, na mesma escala e no visual escolhido, com um botão por animação, **Congelar** e **Mostrar corpo**. Só anima com a prévia na tela; com "reduzir movimento" no sistema, começa congelada.
- Copiar ou baixar o `creature.json` (`CREATURES.md`). A escolha fica no `localStorage` (`palito.creature`).

### Autoria de peças (`src/authoring.ts`, link "Autoria de peças" no cabeçalho ou `#autoria`)

- Entrada: arrastar a pasta da peça (ou `def.json` + `.svg`), "Escolher pasta", "Escolher arquivos" ou, onde existe a File System Access API (Chrome, Edge), **"Abrir pasta e acompanhar mudanças"**: a pasta é relida a cada segundo e a tela se atualiza ao salvar no Inkscape ou no Figma. Só `def.json` e `.svg` são lidos; nada é enviado para fora.
- Uma peça por pasta com `def.json`. Se a pasta carregada tiver várias, aparece um botão para cada uma.
- Roda **o mesmo código do build** (`buildAsset` de `packages/validate`: schema, licenças, créditos por arquivo, sanitizador). Os erros aparecem com arquivo, linha e motivo, com as mesmas mensagens do `npm run build:catalog`. Se o nome da pasta for conhecido, ele precisa ser igual ao id (e a pasta de cima, se for uma categoria, igual a `category`).
- Uma peça com o id de uma existente substitui a antiga só nesta tela, com um aviso.
- **Vista isolada:** a peça sobre o corpo-fantasma, na pose de referência, com as linhas de referência (topo da cabeça y 32, olhos y 80, pés y 296, centro x 100).
- **Grade:** todas as animações × até 8 quadros, com o personagem de teste vestindo a peça (Léo, Nina ou Kai: pele clara, média e escura). Cor de teste ajustável para peças coloríveis.
- **Baixar template (.zip):** os arquivos de `tools/templates/<categoria>/` dentro de `<categoria>/<id>/`, prontos para copiar para `assets/src/parts/`.

## Compartilhar

URL com hash `#c=<base64url do JSON canônico>`. Abrir o link carrega o personagem.

## Critérios de qualidade

- Funciona em 360 px de largura (painel abaixo do palco).
- Controles com área de toque de 44 px e foco visível.
- A animação respeita `prefers-reduced-motion`: fica parada no quadro 0, com navegação manual.
- Sem requisições de rede além dos próprios arquivos (deploy estático, por exemplo no GitHub Pages).
