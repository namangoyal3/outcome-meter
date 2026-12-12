import {files} from '../buyer/pages.mjs';
import fs from 'node:fs';
import path from 'node:path';
for(const [route,[content,type]] of Object.entries(files)){
 const name=route==='/'?'index.html':type.startsWith('text/html')?route.slice(1)+'/index.html':route.slice(1);
 const full=path.resolve('dist',name);fs.mkdirSync(path.dirname(full),{recursive:true});fs.writeFileSync(full,content);
}
