import { copyFileSync } from 'node:fs';

const built = new URL('../target/wasm32-unknown-unknown/tarayici/cizelge_tarayici.wasm', import.meta.url);
copyFileSync(built, new URL('src/cizelge.wasm', import.meta.url));
