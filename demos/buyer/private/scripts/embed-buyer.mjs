import fs from 'node:fs';
import {files} from '../buyer/pages.mjs';
const input=fs.readFileSync(new URL('../worker/index.js',import.meta.url),'utf8');
const marker="import {files} from '../buyer/pages.mjs';";
if(!input.includes(marker))throw Error('Worker embed marker is missing.');
process.stdout.write(input.replace(marker,()=>`const files=${JSON.stringify(files)};`));
