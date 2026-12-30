// node rasteriza.mjs saida.json-lista: [{svg,w,h,png}]
import { chromium } from '/Users/estevamsouza/obra-tempero/tela/node_modules/playwright-core/index.mjs';
import fs from 'fs';
const l=JSON.parse(fs.readFileSync(process.argv[2]));
const b=await chromium.launch({channel:'chrome'});const p=await b.newPage();
for(const {svg,w,h,png} of l){await p.setViewportSize({width:w,height:h});
 const s=fs.readFileSync(svg,'utf8').replace('<svg ',`<svg width="${w}" height="${h}" style="display:block" `);
 await p.setContent(`<body style="margin:0;background:transparent">${s}`);
 await p.screenshot({path:png,omitBackground:true});}
await b.close();
