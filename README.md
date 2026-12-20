# Palito

Gerador modular de personagens 2D em estilo palito para jogos de plataforma em **Godot 4.7**: cabeça redonda grande, membros finos com contorno, cores chapadas.

- **Peças combináveis:** cabelo, chapéu, rosto, blusa, calça, sapatos e acessórios, cada um com sua cor.
- **Desenhou uma vez, anima em tudo:** as peças ficam presas a um esqueleto. Mangas e calças são geradas ao longo dos ossos. Toda animação nova funciona com todas as peças.
- **Leve no jogo:** o jogo guarda só um JSON por personagem e gera a sprite sheet uma vez (SVG → bitmap via ThorVG), com cache em disco. Na hora de jogar, é um `AnimatedSprite2D` comum.
- **Extensível:** o catálogo de peças e animações é feito de dados (JSON + fragmentos SVG), no espírito do Universal LPC Spritesheet Character Generator.

## Estrutura

```
apps/web/              ferramenta web (Vite + TS): criador, prévia de animações, exportação
packages/core/         renderizador TS puro: personagem + pose → SVG
assets/src/            peças e animações (fonte)
assets/dist/           catálogo gerado (não editar)
godot/addons/palito/   addon do Godot: renderizador GDScript, baker, cache, nó PalitoCharacter
godot/demo/            cena de demonstração (plataforma)
schemas/               JSON Schemas (peça, animação, personagem)
tools/                 scripts de build, validação, golden, sync
tests/golden/          SVGs de referência para os testes de paridade
prototype/             protótipo original (referência visual)
docs/                  especificações
```

## Começar

```bash
npm ci
npm run build:catalog
npm run dev
```

No Godot: copie `godot/addons/palito` para o seu projeto, ative o plugin e veja `docs/GODOT_INTEGRATION.md`.

## Licença

- **Código:** MIT (`LICENSE`). Vale para os pacotes, a ferramenta web, as ferramentas e o addon do Godot.
- **Arte:** cada peça declara autor e licença no seu `def.json`; as peças do projeto estão sob CC-BY-4.0 (`assets/LICENSE.md`). Os créditos são exportados em `assets/dist/CREDITS.csv`.
