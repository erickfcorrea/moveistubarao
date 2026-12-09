# Experiência "uau" — Móveis Planejados Tubarão

## Intenção
O cliente achou o site correto, mas sem graça. Ele quer que quem procura móveis planejados entre e pense "nunca vi isso num site de marcenaria", e quer tudo funcionando muito bem no celular. Os diferenciais precisam vir do mundo da marcenaria (projeto → móvel, madeira, acabamentos), não de efeitos genéricos.

## Os 5 recursos (aprovados pelo cliente)
1. **Banner "Do projeto ao móvel"**: um desenho técnico em traço de uma cozinha se desenha e, conforme a rolagem, vira a foto real.
2. **Simulador de acabamentos**: uma ilustração de ambiente em que o visitante troca o padrão de madeira, o puxador e a iluminação e envia a combinação pelo WhatsApp. Os padrões são ilustrativos até o cliente fornecer o catálogo real.
3. **Modo Stories no celular**: as galerias abrem em tela cheia, no estilo dos Stories do Instagram.
4. **Galeria em mosaico** com filtros por ambiente e transições entre páginas (View Transitions).
5. **Quiz "Qual é o seu estilo?"**: 4 perguntas que levam a fotos reais compatíveis e a um contato pelo WhatsApp.

## Restrições
- Site estático: HTML, CSS e JS puros, gerados por `scripts/build.py`, sem framework e sem dependências externas.
- CSP: `script-src 'self'`, sem scripts inline, sem fontes ou imagens externas. Atributos `style` são permitidos.
- Mobile-first, respeitar `prefers-reduced-motion`, acessível por teclado e leitor de tela.
- Manter a identidade atual: logo, azul `#1f2d3a`, madeira `#9c6b3c`, fontes Bona Nova SC e Itim.

## Arquitetura
Cada recurso é um módulo com seu parcial em `src/partials/<nome>.html` (com marcadores `{{CHAVE}}`), o CSS em `assets/css/<nome>.css` e o JS em `assets/js/<nome>.js`. O `build.py` injeta tudo com versão por hash. O catálogo `assets/data/fotos.json` é gerado a partir de `src/site.json` e de `src/estilos.json`.
