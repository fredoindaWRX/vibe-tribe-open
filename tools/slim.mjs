// Runs after npm install: removes builds of dependencies that the server never loads (browser bundles, duplicate
// ES builds, TypeScript sources), so the deployed image stays under the host's size limit.
import { rm } from 'node:fs/promises';
const drop = ['pdf-lib/dist', 'pdf-lib/es', 'pdf-lib/src', 'pdf-lib/ts3.4', 'zod/src'];
for (const d of drop) await rm(new URL('../node_modules/' + d, import.meta.url), { recursive: true, force: true });
console.log('slim: removed', drop.join(', '));
