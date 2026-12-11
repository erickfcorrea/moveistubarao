import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { RAIZ } from '../../../../lib/site.mjs';
const pasta = join(RAIZ, 'src/dados/modelos-monte');
export const getStaticPaths = () => readdirSync(pasta).filter((f) => f.endsWith('.json')).map((f) => ({ params: { modelo: f.replace(/\.json$/, '') } }));
export const GET = ({ params }) => new Response(readFileSync(join(pasta, `${params.modelo}.json`), 'utf8'));
