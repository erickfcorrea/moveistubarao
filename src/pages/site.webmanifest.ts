import { DADOS, IMG } from '../lib/site.mjs';
export const GET = () => new Response(JSON.stringify({
  name: DADOS.nome, short_name: 'Móveis Tubarão', description: DADOS.descricao, lang: 'pt-BR', start_url: '/', display: 'standalone',
  background_color: '#f5f6f7', theme_color: '#1f2d3a',
  icons: [
    { src: `/${IMG}/marca/icone-192.png`, sizes: '192x192', type: 'image/png' },
    { src: `/${IMG}/marca/icone-512.png`, sizes: '512x512', type: 'image/png' },
    { src: `/${IMG}/marca/icone-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
}, null, 2) + '\n');
