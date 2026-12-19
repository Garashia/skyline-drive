// Run with Node.js. No packages, bundler or network connection are needed.
const fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'src',name),'utf8').trim();
const game=['vehicle','materials','shaders','graphics','city','car','scene','hud','canvas','sound','main'].map(f=>'// '+f+'.js\n'+read(f+'.js')).join('\n\n');
new Function("'use strict';\n"+game);
const html=read('shell.html').replace('/*STYLE*/',()=>read('style.css')).replace('/*GAME*/',()=>game);
fs.writeFileSync(path.join(__dirname,'index.html'),html+'\n');
