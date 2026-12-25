# Como adicionar uma peça

## Passo a passo

1. **Escolha a categoria e o tipo** (`ASSET_FORMAT.md`). Chapéu, cabelo, rosto e acessório geralmente são `svg`. Blusa e calça combinam `svg` com `sleeve`/`legwear`. Sapato é `foot`. Item na mão é `held_item`.
2. **Copie o template:** `tools/templates/<category>/` para `assets/src/parts/<category>/<novo_id>/` (ou use "Baixar template" no modo de autoria da ferramenta web). Renomeie a pasta e o `id` no `def.json` juntos: eles precisam ser iguais. O `<g id="art">` de cada template já tem um desenho de exemplo; troque pelo seu.
3. **Desenhe** no Inkscape ou no Figma, dentro de `<g id="art">`, usando o corpo-fantasma de `<g id="guide">` como referência:
   - contorno de 4 em `{{ink}}`, com pontas e junções arredondadas;
   - `{{color}}` onde a cor muda e `{{detail}}` para o tom secundário;
   - personagem olhando para a direita.
4. **Preencha `def.json`:** id, nomes, slots, tags, `hidden_by` e créditos.
5. **Valide:** rode `npm run build:catalog`. Ele aponta atributos proibidos, tokens desconhecidos e créditos faltando.
6. **Teste:** no `npm run dev`, abra **Autoria de peças** e confira a peça em todas as animações e nos 3 personagens de teste. No Chrome ou no Edge, "Abrir pasta e acompanhar mudanças" atualiza a tela sempre que você salvar o SVG.
7. **Gere os goldens**, se a peça entrar nas fixtures, com `npm run golden:update`.
8. **Abra o PR** com uma captura da grade de autoria.

## Licenças aceitas

`CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0`, `OGA-BY-3.0`. Cada arquivo de arte precisa de `authors`, `licenses` e `urls` (de onde veio, ou o perfil do autor). Peças derivadas de outras listam **todos** os autores de origem.

O build gera `assets/dist/CREDITS.csv`. A ferramenta web exporta os créditos só das peças usadas num personagem, e o jogo deve incluir esses créditos.

## Checklist do PR

- [ ] Só elementos e atributos do subconjunto permitido (o build passou).
- [ ] A peça não invade o rosto (y < 70 para peças de cabeça, exceto franjas laterais).
- [ ] Funciona com e sem chapéu (`hidden_by` definido, se precisar).
- [ ] Testada em todas as animações, sem buracos nas juntas.
- [ ] Cor padrão bonita e legível nos tons de pele claro e escuro.
- [ ] Créditos e licença preenchidos.

## Templates

`tools/templates/` tem um template por categoria (`hair`, `hat`, `face`, `top`, `bottom`, `shoes`, `accessory`). Eles são gerados por `npm run templates` (`tools/make-templates.ts`) a partir do próprio core, para que o corpo-fantasma acompanhe o renderizador; não edite à mão. Um teste garante que estão atualizados e que cada um passa no build como peça.

- O fantasma (`<g id="guide">`) é o corpo na pose 0 de `idle`, mais as linhas de referência. Rostos usam a cabeça **de frente**, porque o renderizador comprime a face para o perfil. Sapatos usam a prancheta do pé (`-20 -30 50 50`), com o tornozelo na origem e a sola em y ≈ 10.
- `hair` traz duas camadas (`side.svg` na frente, `side_back.svg` atrás da cabeça). Apague a que não usar, no `def.json` e o arquivo.
- `bottom` é só procedural (`legwear` e `sleeve`), sem SVG; os créditos ficam no `def.json`.
