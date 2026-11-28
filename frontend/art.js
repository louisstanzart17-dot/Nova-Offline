/* ============ icons + original campus artwork ============ */
const IC={
  home:'<path d="M4 11.5 12 5l8 6.500V19a1 1 0 0 1-1 1h-4v-5h-6v5H5a1 1 0 0 1-1-1z"/>',
  plan:'<rect x="4" y="5.500" width="16" height="14.500" rx="3.500"/><path d="M4 10h16M8.500 3.500v4M15.500 3.500v4"/>',
  dream:'<path d="M2.500 9.500 12 5l9.500 4.500L12 14z"/><path d="M6.500 12v4.500c0 1.500 2.500 3 5.500 3s5.500-1.500 5.500-3V12M21.500 9.500V15"/>',
  prize:'<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v3.500M8.500 20h7M10 16.500h4"/>',
  check:'<path d="m5 12.500 4.500 4.500L19 7.500"/>',
  star:'<path d="m12 3.500 2.600 5.300 5.800.8-4.200 4.100 1 5.800L12 16.800 6.800 19.500l1-5.800L3.600 9.600l5.800-.8z"/>',
  flame:'<path d="M12 3c1 3.500 5 5.500 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.500 1 2 2 2-.5-3 .5-5.500 1-8z"/>',
  book:'<path d="M5 5.500A2.500 2.500 0 0 1 7.500 3H19v15H7.500A2.500 2.500 0 0 0 5 20.500zM5 18V5.500M9 7.500h6"/>',
  moon:'<path d="M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M5.600 18.400 7 17M17 7l1.400-1.400"/>',
  cap:'<path d="M2.500 9.500 12 5l9.500 4.500L12 14z"/><path d="M6.500 12v4.500c0 1.500 2.500 3 5.500 3s5.500-1.500 5.500-3V12"/>',
  heart:'<path d="M12 20s-7.500-4.500-7.500-10.200A4.300 4.300 0 0 1 12 7.500a4.300 4.300 0 0 1 7.500 2.300C19.500 15.500 12 20 12 20z"/>',
  pencil:'<path d="M4 20l1-4.500L16.500 4a2 2 0 0 1 3 3L8 18.500zM14.500 6l3.500 3.500"/>',
  close:'<path d="M6 6l12 12M18 6 6 18"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  left:'<path d="M15 5l-7 7 7 7"/>',
  right:'<path d="M9 5l7 7-7 7"/>',
  send:'<path d="M4 12 20 4l-5 16-3.500-6.500z"/>',
  gear:'<path d="M4 7h10M19 7h1M4 17h1M10 17h10"/><circle cx="16.500" cy="7" r="2.500"/><circle cx="7.500" cy="17" r="2.500"/>',
  clock:'<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>',
  sparkle:'<path d="M12 3c.8 4.500 2.500 6.200 7 7-4.500.8-6.200 2.500-7 7-.8-4.500-2.500-6.200-7-7 4.500-.8 6.200-2.500 7-7z"/>',
  trash:'<path d="M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13"/>',
  play:'<path d="M8 5.500v13l11-6.500z"/>',
  pause:'<path d="M8 5v14M16 5v14"/>',
  coffee:'<path d="M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 10h1.500a2.500 2.500 0 0 1 0 5H16M8 3.500v2M12 3.500v2"/>',
  bolt:'<path d="M13 3 5 13.500h6L10 21l8-10.500h-6z"/>',
  wallet:'<path d="M4 7.500A2.500 2.500 0 0 1 6.500 5H18v3"/><path d="M4 7.500V17a2 2 0 0 0 2 2h12.500a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1H6.500A2.500 2.500 0 0 1 4 7.500z"/><circle cx="16" cy="13.500" r="1.200"/>',
  undo:'<path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"/>',
  down:'<path d="M12 5v14M6 13l6 6 6-6"/>',
  up:'<path d="M12 19V5M6 11l6-6 6 6"/>'
};
function ico(n,{cls='',sw=2.2,fill='none',size}={}){
  return `<svg class="${cls}" viewBox="0 0 24 24" ${size?`width="${size}" height="${size}"`:''} fill="${fill}" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]||''}</svg>`;
}

/* Original, generic campus scene (not a real building, no logos or seals). */
function campusSVG(){
  const tree=(x,y,s,c)=>`<g transform="translate(${x} ${y}) scale(${s})"><rect x="-2" y="0" width="4" height="14" rx="2" fill="#B59A87"/><circle cx="0" cy="-3" r="11" fill="${c}"/><circle cx="-7" cy="3" r="7" fill="${c}"/><circle cx="7" cy="3" r="7" fill="${c}"/></g>`;
  const win=(x,y,n)=>Array.from({length:n},(_,i)=>`<rect x="${x+i*11}" y="${y}" width="6" height="10" rx="3" fill="#FFE48A"/>`).join('');
  return `<svg viewBox="0 0 360 150" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Ilustrasi kampus impian dengan kubah perpustakaan, danau, dan pepohonan" xmlns="http://www.w3.org/2000/svg">
  <rect width="360" height="150" fill="#E7DEFB"/>
  <circle cx="288" cy="38" r="20" fill="#FFEBA8"/><circle cx="288" cy="38" r="28" fill="#FFEBA8" opacity=".35"/>
  <g fill="#fff" opacity=".9"><ellipse cx="70" cy="30" rx="26" ry="9"/><ellipse cx="88" cy="24" rx="16" ry="8"/><ellipse cx="200" cy="48" rx="22" ry="7"/><ellipse cx="214" cy="43" rx="12" ry="6"/></g>
  <path d="M0 96 Q60 70 130 90 T260 84 T360 92 V150 H0Z" fill="#CFE0C4"/>
  <path d="M0 108 Q80 88 160 104 T360 100 V150 H0Z" fill="#DDE9D5"/>
  <g><rect x="38" y="70" width="64" height="40" rx="5" fill="#FFF4DE" stroke="#D5BFA3" stroke-width="2"/><path d="M34 72 H106 L70 52Z" fill="#2F3B6B"/>${win(46,84,5)}<rect x="62" y="92" width="16" height="18" rx="8" fill="#9B8275"/></g>
  <g><rect x="150" y="72" width="64" height="40" fill="#FFF4DE" stroke="#D5BFA3" stroke-width="2"/><path d="M158 72 a24 24 0 0 1 48 0z" fill="#2F3B6B"/><rect x="179" y="40" width="4" height="12" fill="#F2C34B"/><path d="M183 40 l12 4 -12 4z" fill="#F2C34B"/>
  <rect x="158" y="76" width="6" height="36" fill="#EBDDBF"/><rect x="172" y="76" width="6" height="36" fill="#EBDDBF"/><rect x="186" y="76" width="6" height="36" fill="#EBDDBF"/><rect x="200" y="76" width="6" height="36" fill="#EBDDBF"/></g>
  <g><rect x="262" y="76" width="58" height="34" rx="5" fill="#FFF4DE" stroke="#D5BFA3" stroke-width="2"/><path d="M258 78 H324 L291 60Z" fill="#2F3B6B"/>${win(270,88,4)}</g>
  ${tree(20,92,.9,'#B9D4A8')}${tree(120,96,1,'#C6DDB6')}${tree(236,94,.85,'#B9D4A8')}${tree(340,96,1,'#C6DDB6')}
  <path d="M0 122 Q90 112 180 120 T360 118 V150 H0Z" fill="#CBC1F2"/>
  <g stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".75"><path d="M40 130 h30M120 136 h40M220 129 h26M290 138 h30"/></g>
  <g fill="none" stroke="#49434C" stroke-width="1.6" stroke-linecap="round" opacity=".55"><path d="M120 22 q4 -4 8 0 q4 -4 8 0"/><path d="M240 14 q3 -3 6 0 q3 -3 6 0"/></g>
  </svg>`;
}

const BADGE_ICONS={first:'check',streak3:'flame',streak7:'sun',early:'sun',night:'moon',worm:'book',dream:'cap',week:'star',lvl5:'sparkle',fokus:'bolt',rajin:'pencil',tabung:'heart'};
