const fs=require('node:fs');
const read=name=>fs.readFileSync(__dirname+'/../src/'+name+'.js','utf8');
module.exports=read('track')+'\n'+read('network')+'\nconst spiralMap='+fs.readFileSync(__dirname+'/../maps/spiral.json','utf8')+';'+'\nconst bayMap='+fs.readFileSync(__dirname+'/../maps/bay.json','utf8')+';\n'+'\nconst hanabiMap='+fs.readFileSync(__dirname+'/../maps/hanabi.json','utf8')+';\n'+'const rushMap='+fs.readFileSync(__dirname+'/../maps/rush.json','utf8')+';\n'+read('corner')+'\n'+read('vehicle')+'\n'+read('festival')+'\n'+read('rush')+'\n';
