// ページの下の空きを、理由ごとに数える（ブラウザのコンソールで使う）。openBook("日本語版") で開き、sum(stats()) を見る。gap は本文の行数
window.openBook=async(label)=>{const css=new CSSStyleSheet();css.replaceSync('#pages .spread{display:flex !important}');
 [...document.querySelectorAll('button')].findLast(b=>b.textContent.trim()===label).click();
 await settle(true);document.adoptedStyleSheets=[...document.adoptedStyleSheets,css];await new Promise(r=>setTimeout(r,400));};
window.settle=async()=>{const t0=Date.now();let n=0;while(Date.now()-t0<40000){await new Promise(r=>setTimeout(r,800));const c=document.querySelectorAll('.markdown-page').length;if(c>100&&c===n&&!document.querySelector('.markdown-measuring'))break;n=c;}};
window.stats=()=>{const P=[...document.querySelectorAll('.markdown-page')].filter(p=>p.querySelector('.tb'));const rows=[];
 P.forEach((p,i)=>{const tb=p.querySelector('.tb'),b=tb.getBoundingClientRect(),k=b.width/tb.offsetWidth,lh=parseFloat(getComputedStyle(tb).lineHeight)*k,last=tb.lastElementChild,nx=P[i+1]?.querySelector('.tb').firstElementChild;if(!last)return;
  const gap=(b.bottom-last.getBoundingClientRect().bottom)/lh;const notes=[...p.querySelectorAll('.footnote')];
  let why='他';if(!nx)why='本の終わり';else if(nx.matches('h1')||nx.hasAttribute('data-start-page'))why='章の終わり';else if(nx.matches('figure'))why='図';else if(nx.matches('h2,h3,h4,h5,h6'))why='見出し';
  else{const r=document.createRange();r.selectNodeContents(nx);const top=[...r.getClientRects()].filter(x=>x.width)[0]?.top;const refs=[...nx.querySelectorAll('[data-footnote]')].filter(e=>e.getBoundingClientRect().top<top+lh*.8);const refs2=[...nx.querySelectorAll('[data-footnote]')].filter(e=>e.getBoundingClientRect().top<top+lh*1.8);
   const multi=nx.getBoundingClientRect().height/lh; why=refs.length?'次の行に註':refs2.length?'次の2行目に註':multi<2.5?'段落の残りが2行':'ほか';}
  rows.push({n:i+1,gap:+gap.toFixed(2),why,notes:notes.length,lines:nx?+(nx.getBoundingClientRect().height/lh).toFixed(1):0});});return rows;};
window.sum=rows=>{const o={};for(const r of rows){const a=o[r.why]??={ページ:0,'1行以上':0,'2行以上':0,'3行以上':0};a.ページ++;if(r.gap>=1)a['1行以上']++;if(r.gap>=2)a['2行以上']++;if(r.gap>=3)a['3行以上']++;}return o;};
