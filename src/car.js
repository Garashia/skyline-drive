// A hand-built fastback. The body and wheel hubs have separate transforms.
function makeCar(gpu,paint,type=0,player=false,flying=false){
  const m=new Mesh(),fx=new Mesh(),coat=(k,t=0)=>rgb(paint).map((v,i)=>v*k+[.085,.12,.19][i]*t);
  const carbon='#121525',rubber='#080b13',silver='#a2abc2',lamp='#ff1638';
  const box=(...args)=>m.box(...args);
  const panel=(a,b,c,d,k)=>m.quad(a,b,c,d,coat(k,.34),4,-1,0,2,1);
  const roof=player?1.335:[1.49,1.38,1.63,1.29][type],hatch=!player&&(type===2||type===0);
  const glass='#091329',rear=hatch?-1.42:-.665,wind=hatch?-2.06:-1.662;
  const waist=hatch?1.01:.945,tail=-2.216;
  // Floor, shoulder line, lower sills and the tapered nose.
  box(0,.351,0,1.68,.37,4.16,rubber);
  const slices=[
    [-2.21,.874,.889,.844,.793,.952],
    [-2.075,.962,.96,.934,.869,.939],
    [-1.46,1.006,.998,.924,.879,.966],
    [-.85,.962,.946,.866,.838,.934],
    [.72,.917,.91,.848,.813,.91],
    [1.32,.963,.961,.886,.831,.875],
    [1.82,.95,.901,.789,.767,.767],
    [2.053,.9,.84,.725,.66,.697],
    [2.206,.795,.721,.626,.52,.648]
  ];
  for(let side of [-1,1]){
    const line=q=>{
      const [z,width,w2,w3,w4,y]=q;
      return [[width*side,.59,z],[w2*side,y-.116,z],[w3*side,y-.025,z],[w4*side,y,z],[0,y+.025,z]]
    };
    for(let j=1;j<slices.length;j++){
      const A=line(slices[j-1]),B=line(slices[j]);
      for(let k=0;k<4;k++)panel(A[k],B[k],B[k+1],A[k+1],[.48,.74,1.07,.86][k]);
    }
    for(let [z,length] of [[-.063,1.88],[-1.998,.39],[1.935,.44]]){
      const x=side*(z<0?.942:.888);
      panel([x,.323,z-length/2],[x,.323,z+length/2],[x,.708,z+length/2],[x,.708,z-length/2],.56);
    }
    for(let axle of [-1.44,1.28]){
      for(let j=0;j<12;j++){
        const arc=(k,R)=>[side*(axle<0?.977:.953),.341+R*sin(k*PI/12),axle+R*cos(k*PI/12)];
        panel(arc(j,.375),arc(j+1,.375),arc(j+1,.476),arc(j,.476),.77);
        m.quad(arc(j,.368),arc(j+1,.368),arc(j+1,.382),arc(j,.382),carbon)
      }
    }
    m.beam([side*.947,.193,-.94],[side*.95,.208,.83],.125,carbon);
    // Side glass and pillars.
    const A=[side*.869,waist,wind],B=[side*.867,.921,.986],
      C=[side*.648,roof-.015,.358],D=[side*.658,roof-.013,rear];
    m.quad(A,B,C,D,glass,5,-1,0,2,1);
    m.beam(A,D,.128,coat(.8));
    m.beam(B,C,.078,coat(.68));
    m.beam(D,C,.063,coat(.88));
    m.beam([side*.85,waist,-.416],[side*.646,roof-.028,-.386],.055,carbon);
    m.beam(A,B,.052,carbon);
    // Mirror stalk, shell and indicator.
    m.beam([side*.86,.927,.694],[side*1.045,.991,.652],.053,carbon);
    box(side*1.061,1.014,.663,.225,.107,.135,coat(.82),4);
    box(side*1.06,.998,.585,.18,.065,.018,glass,5);
    if(player){
      m.beam([side*.89,.847,-.63],[side*.891,.847,-.42],.022,silver);
      m.beam([side*.619,.843,1.24],[side*.42,.723,1.95],.02,coat(.59));
      box(side*.687,.686,2.02,.35,.054,.105,'#f3ffff')
    }
  }
  const rearPane=(u,t)=>[u*mix(.786,.647,t),mix(waist+.016,roof,t),mix(wind,rear,t)];
  m.quad(rearPane(-1,0),rearPane(1,0),rearPane(1,1),rearPane(-1,1),glass,5,-1,1,2,-1);
  for(let s of [-1,1]){
    panel(rearPane(s,0),[s*.906,.898,wind-.046],[s*.699,roof-.015,rear],rearPane(s,1),.92);
    m.beam(rearPane(s,0),rearPane(s,1),.05,coat(1));
  }
  if(player){
    for(let j=1;j<9;j++){
      const t=j/10;
      let a=rearPane(-.956,t),b=rearPane(.956,t);
      a[2]-=.008;b[2]-=.008;m.beam(a,b,.005,'#33334e');
    }
    m.beam(rearPane(-.94,.032),rearPane(.94,.032),.035,carbon);
    box(0,roof-.006,rear-.024,.461,.026,.03,lamp,6);
  }
  panel([-.676,roof,rear],[.676,roof,rear],[.676,roof,.37],[-.676,roof,.37],.95);
  m.quad([-.851,.931,1.102],[.851,.931,1.102],[.671,roof,.374],[-.671,roof,.374],glass,5,-1,0,2,1);
  // Front fascia, headlamps and air intakes.
  box(0,.436,2.092,1.757,.421,.191,coat(.79),4);
  box(0,.314,2.199,1.5,.215,.043,carbon);
  box(0,.182,2.109,1.854,.068,.297,carbon);
  for(let s of [-1,1]){
    box(s*.622,.562,2.206,.44,.075,.044,'#d7f6ff');
    fx.halo(s*.627,.566,2.271,1.6,'#a4edff')
  }
  // Rear bumper with twin stepped light blades.
  box(0,.571,-2.086,1.786,.692,.255,coat(.666),4);
  const Q=(x,y,off=0)=>[x,y,tail+off];
  const face=(p,c,mat=0,off=0)=>m.quad(...p.map(([x,y])=>Q(x,y,off)),c,mat,-1,0,2,1);
  face([[-.872,.695],[.872,.695],[.904,.889],[-.904,.889]],'#080b1b',0,-.009);
  face([[-.886,.889],[.886,.889],[.847,.962],[-.847,.962]],coat(.84),4,-.013);
  face([[-.778,.167],[.778,.167],[.902,.385],[-.902,.385]],rubber,0,-.015);
  face([[-.479,.276],[.479,.276],[.372,.459],[-.372,.459]],'#22263a',0,-.022);
  box(0,.246,-2.212,1.747,.055,.195,'#101221');
  for(let s of [-1,1]){
    const patch=(q,c,k=0,o=-.018)=>face(q.map(([x,y])=>[x*s,y]),c,k,o);
    patch([[.875,.395],[.97,.442],[.955,.843],[.875,.89]],coat(.72),4);
    patch([[.772,.693],[.946,.714],[.964,.873],[.812,.887]],carbon,0,-.024);
    patch([[.371,.686],[.871,.686],[.777,.635],[.309,.635]],coat(.94),4,-.024);
    patch([[.431,.721],[.852,.721],[.931,.858],[.332,.858]],'#791122',0,-.027);
    patch([[.324,.814],[.896,.814],[.928,.857],[.306,.857]],'#ff3851',6,-.034);
    patch([[.466,.738],[.841,.738],[.873,.782],[.421,.782]],'#ff1738',6,-.034);
    patch([[.336,.839],[.909,.839],[.924,.857],[.312,.857]],'#ffab96',6,-.035);
    patch([[.863,.743],[.899,.743],[.937,.856],[.902,.856]],lamp,6,-.035);
    patch([[.569,.448],[.877,.433],[.847,.565],[.621,.591]],carbon,0,-.027);
    patch([[.611,.56],[.848,.535],[.862,.554],[.609,.585]],'#d31833',6,-.031);
    patch([[.594,.395],[.849,.395],[.913,.465],[.905,.427]],coat(1),4,-.04);
    if(player){
      for(let j=0;j<3;j++)box(.742*s,.463+j*.027,-2.25,.201,.011,.021,'#48435a');
      // Squared exhaust bezel and rear diffuser vanes.
      box(s*.625,.312,-2.27,.316,.115,.1,silver);
      box(s*.625,.312,-2.325,.276,.089,.025,rubber);
      for(let j=0;j<3;j++)box(s*(.086+.133*j),.211,-2.235,.025,.146,.202,'#282736');
      box(s*.493,.631,-2.248,.158,.023,.022,'#dad7de');
      box(s*.463,.63,-2.262,.018,.023,.012,'#df3451')
    }
    fx.halo(s*.694,.79,-2.31,.78,'#ff0615');
    fx.halo(s*.849,.821,-2.31,.454,'#ff1a16');
  }
  box(0,.804,-2.249,.836,.024,.021,lamp,6);
  box(0,.723,-2.254,.104,.049,.022,silver);
  box(0,.715,-2.269,.054,.032,.016,carbon);
  box(0,.538,-2.238,.518,.198,.059,'#282435');
  m.image(Q(-.231,.465,-.055),Q(.231,.465,-.055),Q(.231,.606,-.055),Q(-.231,.606,-.055),[0,1490,570,173]);
  box(0,.417,-2.258,.35,.021,.029,'#454056',12);
  if(player){
    // Ducktail spoiler and roof antenna.
    box(0,.992,-2.116,1.82,.048,.169,'#141827');
    box(0,1.019,-2.128,1.82,.009,.137,'#74718c');
    box(0,roof+.04,-.466,.048,.071,.157,coat(.65));
    for(let s of [-1,1]){
      box(.693*s,.973,-2.101,.097,.069,.113,carbon);
      m.beam([.905*s,.984,-2.144],[.932*s,.945,-1.91],.055,carbon)
    }
  }else{
    for(let x of [-.831,.831])for(let z of [-1.44,1.28])box(x,.34,z,.285,.669,.678,rubber);
    if(flying){
      box(0,.156,0,1.59,.07,3.75,'#252d43');
      for(const z of [-1.44,1.28])box(0,.13,z,1.78,.08,.13,'#55586b');
      for(const x of [-.55,.55])box(x,.12,-.35,.064,.066,3.29,'#757283')
    }
    if(!flying)m.quad([-1.69,.031,-3.36],[1.69,.031,-3.36],[1.69,.031,3.36],[-1.69,.031,3.36],rubber,7,-1,-1,2,2)
  }
  return {body:gpu.upload(m),fx:gpu.upload(fx)}
}
function makeWheel(gpu){
  const m=new Mesh(),count=32;
  for(let s of [-1,1]){
    const p=(i,r,x)=>[x*s,cos(i*2*PI/count)*r,sin(i*2*PI/count)*r];
    for(let j=0;j<count;j++){
      const rim=(r,R,x,X,c)=>m.quad(p(j,r,x),p(j+1,r,x),p(j+1,R,X),p(j,R,X),c);
      rim(.341,.341,0,.119,j%2?'#10121c':'#121622');
      rim(.341,.31,.119,.148,'#0a0d17');
      rim(.31,.249,.148,.148,'#141726');
      rim(.249,.23,.148,.148,'#969bae');
      rim(.23,0,.139,.139,'#111521');
      if(j%4===0)rim(.227,.05,.152,.152,'#7f879b');
    }
  }
  return gpu.upload(m);
}
