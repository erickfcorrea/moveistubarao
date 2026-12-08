# Refino do front-end — Móveis Planejados Tubarão

## Intenção
O site é o portfólio da marcenaria. Ele mostra os projetos por ambiente e leva o visitante ao contato (WhatsApp, Instagram, endereço). Este trabalho **melhora o que já existe**, sem fazer um redesign. As páginas, a navegação, a logo, o banner da home, a galeria em grade e o rodapé continuam os mesmos. O resultado precisa parecer feito à mão, não um template genérico de IA.

## Objetivos
- Acabamento mais atual: espaçamento, tipografia, sombras, cantos e estados de hover/foco.
- Paleta mais sóbria, próxima da atual (azul-escuro como base). O vermelho de destaque vira um tom mais quente, combinando com madeira.
- Ícones do rodapé em SVG inline, no lugar das imagens do flaticon (que dependem de um site externo).
- Galeria: carregamento das imagens sob demanda (`loading="lazy"`) e visualização ampliada (lightbox) com navegação por teclado e por toque.
- Menu mobile acessível (`aria-expanded`, fechar com Esc).
- Botão flutuante de WhatsApp usando o número que já está no rodapé (contato fácil de achar).
- Animação de entrada discreta, desligada quando o sistema pede `prefers-reduced-motion`.

## O que não muda
Os nomes dos arquivos HTML (para não quebrar links), os textos, a ordem das fotos, as fontes (Bona Nova SC + Itim) e a estrutura das seções. Nenhum framework novo; continua HTML, CSS e JS puros.

## Restrições
Site estático no GitHub Pages (repositório `erickfcorrea/moveistubarao`).

## Abordagens
- **A (escolhida pelo Erick):** melhorar o visual e unificar o código: um `assets/css/site.css` e um `assets/js/site.js` compartilhados pelas 7 páginas. Uma mudança futura vale para todas.
- B: retoques arquivo por arquivo, mantendo os 14 CSS/JS duplicados. Foi descartada porque deixa a manutenção 7 vezes maior.

## Bugs a corrigir
- Os `.js` de cada página são carregados como `<link rel="stylesheet">` e não rodam. Além disso, o código deles quebraria (tenta usar `querySelector("index.html")`). Eles serão removidos.
- Na home, o menu marca "Cozinhas" como ativo.
- O favicon de `comercial.html` aponta para `assets/logos/`, uma pasta que não existe.
- Algumas páginas não carregam a fonte do Google Fonts.
- O ano do rodapé está fixo em 2025.

## Decisões deixadas para quem implementar
Os valores exatos da paleta e dos espaçamentos, seguindo o skill frontend-design e respeitando o visual atual.
