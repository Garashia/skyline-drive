const fs=require('node:fs');
const read=name=>fs.readFileSync(__dirname+'/../src/'+name+'.js','utf8');
module.exports=read('track')+'\nconst bayMap='+fs.readFileSync(__dirname+'/../maps/bay.json','utf8')+';\n'+read('vehicle');
