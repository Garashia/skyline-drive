// Generate independent pages with the same validated, editable course.
const fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'src',name),'utf8').trim();
const track=read('track.js');
const Tracks=new Function(track+';return Tracks')();
const map=Tracks.parse(JSON.parse(fs.readFileSync(path.join(__dirname,'maps/bay.json'),'utf8')));
const stats=Tracks.inspect(map);
if(stats.issue)throw Error(stats.issue.message);
const network=read('network.js');
const Routes=new Function(network+';return Routes')();
const net=Routes.compile(JSON.parse(fs.readFileSync(path.join(__dirname,'maps/spiral.json'),'utf8')));
const parade=Routes.compile(JSON.parse(fs.readFileSync(path.join(__dirname,'maps/hanabi.json'),'utf8')));
const rush=Routes.compile(JSON.parse(fs.readFileSync(path.join(__dirname,'maps/rush.json'),'utf8')));
for(const m of [net,parade,rush])if(m.errors.length)throw Error(m.errors[0].msg);
function build(dest,template,style,sources){
  const code=[track,...(dest==='b7.html'?[]:[network,'const spiralMap='+JSON.stringify(net.data)+';','const hanabiMap='+JSON.stringify(parade.data)+';','const rushMap='+JSON.stringify(rush.data)+';']),'const bayMap='+JSON.stringify(map)+';',...sources.map(f=>'// '+f+'.js\n'+read(f+'.js'))].join('\n\n');
  new Function("'use strict';\n"+code);
  const html=read(template).replace('/*STYLE*/',()=>style.split(' ').map(read).join('\n')).replace('/*GAME*/',()=>code);
  fs.writeFileSync(path.join(__dirname,dest),html+'\n');
}
build('index.html','shell.html','style.css rush.css',['corner','vehicle','festival','rush','materials','shaders','graphics','city','car','stunts','scene','hud','canvas','network-view','fireworks','sparks','spectacle','sound','main']);
build('b7.html','editor.html','editor.css',['draft','plan','editor']);
build('editor.html','studio.html','editor.css studio.css',['route-draft','plan','studio-draw','studio']);
