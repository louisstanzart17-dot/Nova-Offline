/* ============ NOVI — original mascot, drawn in code ============ */
const NV = {cream:'#FFF4DE',edge:'#D5BFA3',ink:'#49434C',lav:'#DCCCFB',lavD:'#B7A0EE',pink:'#F4B3C8',pinkD:'#EE8FAE',
  butter:'#FFEBA8',butterD:'#F2C34B',navy:'#2F3B6B',navyD:'#232C54',sage:'#CFE0C4',brown:'#9B8275',page:'#FFFDF7'};

function fluffPath(cx,cy,rx,ry,n){
  const pts=[];
  for(let i=0;i<n;i++){const a=i/n*Math.PI*2-Math.PI/2;pts.push([cx+rx*Math.cos(a),cy+ry*Math.sin(a)]);}
  let d='M'+pts[0].map(v=>v.toFixed(1)).join(' ');
  for(let i=1;i<=n;i++){
    const p=pts[i%n],q=pts[i-1];
    const c=Math.hypot(p[0]-q[0],p[1]-q[1]);
    const r=(c*.74).toFixed(1);
    d+=` A${r} ${r} 0 0 1 ${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  }
  return d+'Z';
}
const NV_BODY=fluffPath(100,116,64,56,20);

function nvEye(x,y,o={}){
  const rx=o.rx||10.5, ry=o.ry||12.5, lx=o.lx||0, ly=o.ly||0;
  let s=`<ellipse cx="${x+lx*.5}" cy="${y+ly*.5}" rx="${rx}" ry="${ry}" fill="${NV.ink}"/>`+
        `<circle cx="${x-3.2+lx}" cy="${y-4.5+ly}" r="${o.hl||4.2}" fill="#fff"/><circle cx="${x+3.4+lx}" cy="${y+4+ly}" r="2" fill="#fff"/>`;
  if(o.star) s+=`<path d="M${x+4+lx} ${y-8+ly} l1.2 2.6 2.6 1.2 -2.6 1.2 -1.2 2.6 -1.2 -2.6 -2.6 -1.2 2.6 -1.2z" fill="#fff"/>`;
  if(o.lid){
    const top=y-ry-3, lidY=y-ry+2*ry*o.lid;
    s+=`<path d="M${x-rx-3} ${top} H${x+rx+3} V${lidY} Q${x} ${lidY+5} ${x-rx-3} ${lidY}Z" fill="${NV.cream}"/>`+
       `<path d="M${x-rx} ${lidY+.5} Q${x} ${lidY+5} ${x+rx} ${lidY+.5}" fill="none" stroke="${NV.ink}" stroke-width="2.6" stroke-linecap="round"/>`;
  }
  return s;
}
function nvHappyEye(x,y){return `<path d="M${x-9} ${y+3} Q${x} ${y-10} ${x+9} ${y+3}" fill="none" stroke="${NV.ink}" stroke-width="3.4" stroke-linecap="round"/>`;}
const nvStroke=(d,w=2.8)=>`<path d="${d}" fill="none" stroke="${NV.ink}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const nvPaw=(x,y,rot=0,rx=9,ry=10.5)=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" transform="rotate(${rot} ${x} ${y})" fill="${NV.cream}" stroke="${NV.edge}" stroke-width="2.4"/>`;
const nvSpark=(x,y,s,c,cls='')=>`<path class="nv-twinkle ${cls}" d="M${x} ${y-s} Q${x} ${y} ${x+s} ${y} Q${x} ${y} ${x} ${y+s} Q${x} ${y} ${x-s} ${y} Q${x} ${y} ${x} ${y-s}Z" fill="${c}"/>`;

function nvCap(tilt=0){
  return `<g transform="rotate(${tilt} 100 60)">
    <path d="M70 60 v12 q30 13 60 0 v-12z" fill="${NV.navyD}"/>
    <path d="M48 58 L100 38 L152 58 L100 78z" fill="${NV.navy}" stroke="${NV.navyD}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M62 58 L100 44 L138 58" fill="none" stroke="rgba(255,255,255,.22)" stroke-width="2" stroke-linecap="round"/>
    <circle cx="100" cy="58" r="4" fill="${NV.butterD}"/>
    <path d="M100 58 L142 62 L143 80" fill="none" stroke="${NV.butterD}" stroke-width="2.4" stroke-linecap="round"/>
    <rect x="139" y="78" width="8" height="13" rx="3" fill="${NV.butter}" stroke="${NV.butterD}" stroke-width="2"/>
  </g>`;
}
function nvScarf(){
  return `<path d="M128 150 L142 152 L148 186 L130 188 Z" fill="${NV.butter}" stroke="${NV.butterD}" stroke-width="2.2" stroke-linejoin="round"/>
   <path d="M130.500 172 L146 170.500 M130 179 L147 177.500" stroke="${NV.navy}" stroke-width="3" stroke-linecap="round"/>
   <path d="M44 132 Q100 156 156 132 L152 146 Q100 171 48 146 Z" fill="${NV.butter}" stroke="${NV.butterD}" stroke-width="2.4" stroke-linejoin="round"/>
   <path d="M62 142 L63 151 M138 142 L137 151" stroke="${NV.navy}" stroke-width="3" stroke-linecap="round" opacity=".85"/>`;
}
function nvFeet(){
  return `<g><ellipse cx="74" cy="176" rx="15" ry="9" fill="${NV.cream}" stroke="${NV.edge}" stroke-width="2.4"/><ellipse cx="126" cy="176" rx="15" ry="9" fill="${NV.cream}" stroke="${NV.edge}" stroke-width="2.4"/>
  <circle cx="74" cy="179" r="3.6" fill="${NV.lav}"/><circle cx="126" cy="179" r="3.6" fill="${NV.lav}"/></g>`;
}
function nvClosedBook(){
  return `<g><rect x="72" y="156" width="56" height="32" rx="5" fill="${NV.lav}" stroke="${NV.lavD}" stroke-width="2.4"/>
  <rect x="72" y="156" width="9" height="32" rx="4" fill="${NV.butter}" stroke="${NV.butterD}" stroke-width="2"/>
  <path d="M92 168 h24 M92 175 h16" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".9"/>
  <path d="M126 160 v24" stroke="#fff" stroke-width="3" opacity=".7"/></g>`;
}
function nvOpenBook(){
  return `<g><path d="M58 162 L100 168 L100 190 L58 184 Z" fill="${NV.page}" stroke="${NV.lavD}" stroke-width="2.4" stroke-linejoin="round"/>
  <path d="M142 162 L100 168 L100 190 L142 184 Z" fill="${NV.page}" stroke="${NV.lavD}" stroke-width="2.4" stroke-linejoin="round"/>
  <path d="M66 171 L92 175 M66 177 L88 180.500 M108 175 L134 171 M112 180.500 L134 177" stroke="${NV.pink}" stroke-width="2.4" stroke-linecap="round"/></g>`;
}
function nvPencil(){
  return `<g transform="rotate(38 152 150)"><rect x="148" y="116" width="8" height="38" rx="2" fill="${NV.butter}" stroke="${NV.butterD}" stroke-width="2"/>
  <rect x="148" y="112" width="8" height="8" rx="2" fill="${NV.pinkD}"/><path d="M148 154 L152 163 L156 154Z" fill="${NV.cream}" stroke="${NV.butterD}" stroke-width="1.6" stroke-linejoin="round"/><path d="M150.800 160 L152 163 L153.200 160Z" fill="${NV.ink}"/></g>`;
}
function nvCup(){
  return `<g><path class="nv-steam" d="M94 156 q-3 -4 0 -7 q3 -3 0 -6" fill="none" stroke="${NV.brown}" stroke-width="2.4" stroke-linecap="round"/><path class="nv-steam d2" d="M106 156 q-3 -4 0 -7 q3 -3 0 -6" fill="none" stroke="${NV.brown}" stroke-width="2.4" stroke-linecap="round"/>
  <path d="M82 160 H118 L114 186 Q112 190 106 190 H94 Q88 190 86 186 Z" fill="#fff" stroke="${NV.lavD}" stroke-width="2.4" stroke-linejoin="round"/>
  <path d="M118 166 q12 0 11 9 q-1 8 -12 7" fill="none" stroke="${NV.lavD}" stroke-width="2.6" stroke-linecap="round"/>
  <path d="M85 165 H115 L113.500 172 H86.500Z" fill="#B98F6E" opacity=".9"/></g>`;
}

function noviSVG(mood='happy',opt={}){
  const item=opt.item===undefined ? (mood==='happy'?'book':null) : opt.item;
  let cap=0, brows='', eyes='', mouth='', extra='', paws='', blush=1, itemSvg='', behind='';
  const L=76,R=124,Y=108;
  switch(mood){
    case 'studying':
      cap=0; eyes=nvEye(L,Y+2,{ly:5,ry:11.5})+nvEye(R,Y+2,{ly:5,ry:11.5});
      mouth=nvStroke('M95 127 Q100 131 105 127');
      itemSvg=nvOpenBook(); paws=nvPaw(66,172,10)+nvPaw(134,172,-10)+nvPencil()+nvPaw(146,160,-10,8,9);
      paws=nvPaw(64,174,8)+nvPencil()+nvPaw(148,164,0,8,9);
      break;
    case 'sleepy':
      cap=9; eyes=nvEye(L,Y+3,{lid:.58,ry:11})+nvEye(R,Y+3,{lid:.58,ry:11});
      mouth=`<ellipse cx="100" cy="127" rx="3.6" ry="4.6" fill="${NV.pinkD}" stroke="${NV.ink}" stroke-width="2.4"/>`;
      itemSvg=nvCup(); paws=nvPaw(84,176,0,8,9)+nvPaw(116,176,0,8,9);
      extra=`<g class="nv-float" fill="none" stroke="${NV.lavD}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M150 52 h11 l-11 13 h11"/></g><g class="nv-float" style="animation-delay:.9s" fill="none" stroke="${NV.lavD}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M170 34 h8 l-8 9.500 h8"/></g>`;
      break;
    case 'encouraging':
      eyes=nvEye(L,Y,{star:1})+nvEye(R,Y,{star:1});
      brows=nvStroke(`M62 88 L86 93`,3.2)+nvStroke(`M138 88 L114 93`,3.2);
      mouth=`<path d="M90 121 Q100 136 110 121Z" fill="${NV.pinkD}" stroke="${NV.ink}" stroke-width="2.6" stroke-linejoin="round"/>`;
      paws=nvPaw(38,142,-10)+`<g class="nv-wave">${nvPaw(166,104,10,10,11)}<path d="M160 100 q6 -4 12 0" fill="none" stroke="${NV.edge}" stroke-width="2" stroke-linecap="round"/></g>`;
      extra=nvSpark(30,76,7,NV.butterD)+nvSpark(176,70,6,NV.pinkD,'d2')+nvSpark(22,118,4.5,NV.lavD,'d3');
      break;
    case 'celebrating':
      eyes=nvHappyEye(L,Y)+nvHappyEye(R,Y);
      mouth=`<path d="M88 119 Q100 144 112 119Z" fill="${NV.pinkD}" stroke="${NV.ink}" stroke-width="2.6" stroke-linejoin="round"/><path d="M94 130 Q100 124 106 130" fill="${NV.pink}"/>`;
      paws=nvPaw(30,98,-25,9,11)+nvPaw(170,98,25,9,11); cap=-4;
      extra=nvSpark(24,60,8,NV.butterD)+nvSpark(178,52,9,NV.pinkD,'d2')+nvSpark(40,28,5,NV.lavD,'d3')+nvSpark(160,22,5,NV.butterD,'d2')+
        `<g><rect class="nv-confetti" x="52" y="12" width="7" height="12" rx="2" fill="${NV.pinkD}"/><rect class="nv-confetti d2" x="96" y="6" width="7" height="12" rx="2" fill="${NV.lavD}"/><circle class="nv-confetti d3" cx="128" cy="14" r="4.500" fill="${NV.butterD}"/><circle class="nv-confetti d4" cx="14" cy="38" r="4" fill="${NV.sage}"/><rect class="nv-confetti d3" x="182" y="30" width="7" height="12" rx="2" fill="${NV.sage}"/><circle class="nv-confetti" cx="76" cy="4" r="3.500" fill="${NV.butterD}"/></g>`;
      itemSvg='';
      break;
    case 'thinking':
      cap=-5; eyes=nvEye(L,Y,{lx:3,ly:-3})+nvEye(R,Y,{lx:3,ly:-3});
      brows=nvStroke('M64 90 Q74 85 86 89',2.8)+nvStroke('M114 86 Q126 80 136 85',2.8);
      mouth=nvStroke('M95 128 Q100 125 105 128');
      paws=nvPaw(38,142,-10)+nvPaw(112,146,-20,8.500,9.500);
      extra=`<circle cx="152" cy="44" r="3" fill="#fff" stroke="${NV.lavD}" stroke-width="2"/><circle cx="160" cy="34" r="4.500" fill="#fff" stroke="${NV.lavD}" stroke-width="2"/>
        <ellipse cx="172" cy="18" rx="22" ry="14" fill="#fff" stroke="${NV.lavD}" stroke-width="2.4"/>
        <circle class="nv-dot" cx="162" cy="18" r="3" fill="${NV.lavD}"/><circle class="nv-dot d2" cx="172" cy="18" r="3" fill="${NV.lavD}"/><circle class="nv-dot d3" cx="182" cy="18" r="3" fill="${NV.lavD}"/>`;
      break;
    case 'confused':
      cap=10; eyes=nvEye(L,Y,{})+nvEye(R,Y+2,{rx:8,ry:8.500,hl:3.4});
      brows=nvStroke('M64 86 Q75 78 87 86',2.8)+nvStroke('M114 94 L136 90',2.8);
      mouth=nvStroke('M90 127 q3.500 -5 7 0 t7 0 t7 0',2.6);
      paws=nvPaw(38,142,-10)+nvPaw(162,142,10);
      extra=`<g class="nv-float"><path d="M152 38 q0 -13 11 -13 q11 0 11 10 q0 7 -9 10 q-2 1 -2 6" fill="none" stroke="${NV.lavD}" stroke-width="4.200" stroke-linecap="round"/><circle cx="163" cy="62" r="2.800" fill="${NV.lavD}"/></g>
        <path d="M54 104 q-5 7 0 11 q5 -4 0 -11z" fill="#CFE6F7" stroke="#9FC6E0" stroke-width="1.500" transform="translate(-4 -20)"/>`;
      break;
    default: /* happy */
      eyes=nvEye(L,Y)+nvEye(R,Y);
      mouth=nvStroke('M90 121 Q100 133 110 121');
      paws=nvPaw(38,142,-10)+nvPaw(162,142,10);
      extra=nvSpark(30,80,6,NV.butterD)+nvSpark(172,86,5,NV.pinkD,'d2');
      if(item==='book'){itemSvg=nvClosedBook();paws=nvPaw(66,174,0,8.500,9.500)+nvPaw(134,172,0,8.500,9.500);}
  }
  const cheeks=blush?`<ellipse cx="58" cy="126" rx="8.500" ry="5.500" fill="${NV.pink}" opacity=".8"/><ellipse cx="142" cy="126" rx="8.500" ry="5.500" fill="${NV.pink}" opacity=".8"/>`:'';
  const view=opt.crop?'26 24 148 150':'0 0 200 200';
  const id=opt.label||('Maskot NOVI, ekspresi '+mood);
  return `<svg class="nv nv-${mood}" viewBox="${view}" role="img" aria-label="${id}" xmlns="http://www.w3.org/2000/svg">
    ${opt.crop?'':`<ellipse cx="100" cy="191" rx="48" ry="5" fill="${NV.brown}" opacity=".14"/>`}
    <circle cx="44" cy="82" r="11" fill="${NV.cream}" stroke="${NV.edge}" stroke-width="2.4"/><circle cx="44" cy="82" r="5.500" fill="${NV.lav}"/>
    <circle cx="156" cy="82" r="11" fill="${NV.cream}" stroke="${NV.edge}" stroke-width="2.4"/><circle cx="156" cy="82" r="5.500" fill="${NV.lav}"/>
    ${nvFeet()}
    <path d="${NV_BODY}" fill="${NV.cream}" stroke="${NV.edge}" stroke-width="2.6" stroke-linejoin="round"/>
    <ellipse cx="74" cy="82" rx="16" ry="7" transform="rotate(-18 74 82)" fill="#fff" opacity=".55"/>
    <path d="M96 76 q-7 11 -2 16 q8 -5 2 -16z M106 78 q6 8 1 13 q-6 -4 -1 -13z" fill="${NV.lav}"/>
    ${nvCap(cap)}
    ${nvScarf()}
    ${cheeks}${brows}${eyes}${mouth}
    ${itemSvg}${paws}${extra}
  </svg>`;
}
const noviHTML=(mood,opt={})=>`<div class="novi-wrap${opt.still?' still':''}">${noviSVG(mood,opt)}</div>`;
