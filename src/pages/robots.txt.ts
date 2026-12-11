import { DADOS } from '../lib/site.mjs';
export const GET = () => new Response(`User-agent: *\nAllow: /\n\nSitemap: ${DADOS.url}/sitemap.xml\n`);
