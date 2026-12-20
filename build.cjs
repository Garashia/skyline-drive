// Generate two independent pages with the same validated, editable course.
const fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'src',name),'utf8').trim();
const track=read('track.js');
const Tracks=new Function(track+';return Tracks')();
const map=Tracks.parse(JSON.parse(fs.readFileSync(path.join(__dirname,'maps/bay.json'),'utf8')));
const stats=Tracks.inspect(map);
if(stats.issue)throw Error(stats.issue.message);
function build(dest,template,style,sources){
  const code=[track,'const bayMap='+JSON.stringify(map)+';',...sources.map(f=>'// '+f+'.js\n'+read(f+'.js'))].join('\n\n');
  new Function("'use strict';\n"+code);
  const html=read(template).replace('/*STYLE*/',()=>read(style)).replace('/*GAME*/',()=>code);
  fs.writeFileSync(path.join(__dirname,dest),html+'\n');
}
build('index.html','shell.html','style.css',['vehicle','materials','shaders','graphics','city','car','scene','hud','canvas','sound','main']);
build('editor.html','editor.html','editor.css',['draft','plan','editor']);
