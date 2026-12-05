(() => {
  const villages = window.VILLAGES;
  const get = id => document.getElementById(id);
  const select = get('network-village');
  const graph = get('graph');
  const canvas = get('edges');
  const layer = get('graph-nodes');
  const detail = get('network-detail');
  const reset = get('reset-graph');
  const colors = ['#87d7d5','#f6c878','#e9a9c4','#b4b0fa','#a9d39d','#f3a77d','#9ccef8'];
  let current, network, nodes, parts, selected, drag, sequence = 0, settlement = 0;

  for (const v of villages) select.add(new Option(v.village,v.slug));
  const requested = new URLSearchParams(location.search).get('village');
  select.value = villages.some(v=>v.slug===requested) ? requested : villages[0].slug;

  function el(tag,text,className) {
    const item=document.createElement(tag);
    if(text)item.textContent=text;
    if(className)item.className=className;
    return item;
  }
  function bounds() {
    const w=graph.clientWidth,h=graph.clientHeight;
    const padX=Math.min(63,w*.15),padY=Math.min(49,h*.15);
    return {w,h,minX:padX,maxX:w-padX,minY:padY,maxY:h-padY};
  }
  function clamp(x,min,max){return Math.min(max,Math.max(min,x));}
  function motionFor(item) {
    cancelAnimationFrame(settlement);
    const original = new Map([...nodes].map(([id, n]) => [id, {...n.pos}]));
    const weights = new Map([[item.id, 1]]);
    const neighbors = id => network.links.filter(e => e.source_id === id || e.target_id === id);
    for (const edge of neighbors(item.id)) {
      const id = edge.source_id === item.id ? edge.target_id : edge.source_id;
      weights.set(id, .13 + Math.min(.13, edge.strength * .018));
    }
    for (const [id, weight] of [...weights]) {
      if (id === item.id) continue;
      for (const edge of neighbors(id)) {
        const next = edge.source_id === id ? edge.target_id : edge.source_id;
        if (next === item.id) continue;
        weights.set(next, Math.max(weights.get(next) || 0, weight * .28));
      }
    }
    return {id:item.id, original, weights, dx:0, dy:0};
  }
  function pull(motion, neighborRatio = 1) {
    const b = bounds();
    if (!b.w || !b.h) return;
    for (const [id, weight] of motion.weights) {
      const origin = motion.original.get(id);
      const factor = id === motion.id ? 1 : weight * neighborRatio;
      nodes.get(id).pos = {
        x:clamp(origin.x*b.w+motion.dx*factor,b.minX,b.maxX)/b.w,
        y:clamp(origin.y*b.h+motion.dy*factor,b.minY,b.maxY)/b.h
      };
    }
    paint();
  }
  function move(motion,x,y){
    const b=bounds(),origin=motion.original.get(motion.id);
    motion.dx=clamp(x,b.minX,b.maxX)-origin.x*b.w;
    motion.dy=clamp(y,b.minY,b.maxY)-origin.y*b.h;
    pull(motion);
  }
  function settle(motion) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      pull(motion,.44); return;
    }
    const start = performance.now();
    function step(now) {
      const elapsed=Math.min(1,(now-start)/190);
      pull(motion,.44+.56*(1-elapsed)**2);
      if(elapsed<1) settlement=requestAnimationFrame(step);
    }
    settlement=requestAnimationFrame(step);
  }
  function arrange() {
    if(!network)return;
    const xs=network.items.map(o=>o.x),ys=network.items.map(o=>o.y);
    const extent=[Math.min(...xs),Math.max(...xs),Math.min(...ys),Math.max(...ys)];
    const b=bounds();
    for(const node of nodes.values()) {
      const cx=(node.x-extent[0])/(extent[1]-extent[0]||1);
      const cy=(node.y-extent[2])/(extent[3]-extent[2]||1);
      node.pos={x:(b.minX+cx*(b.maxX-b.minX))/b.w,y:(b.minY+(1-cy)*(b.maxY-b.minY))/b.h};
    }
    paint();
  }
  function paint() {
    if(!network)return;
    const {w,h}=bounds();
    if(!w||!h)return;
    const ratio=Math.min(2,window.devicePixelRatio||1);
    if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
      canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    }
    const c=canvas.getContext('2d');
    c.setTransform(ratio,0,0,ratio,0,0);
    c.clearRect(0,0,w,h);
    const related=new Set();
    for(const link of network.links){
      const a=nodes.get(link.source_id), b=nodes.get(link.target_id);
      const highlighted=selected===a.id||selected===b.id;
      if(highlighted){related.add(a.id);related.add(b.id);}
      c.beginPath();
      c.moveTo(a.pos.x*w,a.pos.y*h);
      c.lineTo(b.pos.x*w,b.pos.y*h);
      c.lineWidth=.8+Math.min(2.9,link.strength*.34)+(highlighted?1:0);
      c.strokeStyle=highlighted?'#d3b582':selected===null?'#7085a5':'#485a75';
      c.globalAlpha=highlighted?.94:selected===null?.54:.20;
      c.stroke();
    }
    for(const n of nodes.values()){
      const chip=parts.get(n.id);
      chip.style.left=(n.pos.x*100)+'%';
      chip.style.top=(n.pos.y*100)+'%';
      chip.setAttribute('aria-pressed',String(n.id===selected));
      chip.classList.toggle('dim',selected!==null&&n.id!==selected&&!related.has(n.id));
    }
  }
  function selectWord(id) {
    selected=id;
    const term=nodes.get(id);
    const neighbors=network.links.filter(e=>e.source_id===id||e.target_id===id)
      .sort((a,b)=>b.strength-a.strength)
      .map(e=>({term:nodes.get(e.source_id===id?e.target_id:e.source_id),count:e.strength}));
    const list=el('ul','','neighbor-list');
    for(const link of neighbors) {
      const row=el('li');
      const button=el('button',link.term.label);
      button.type='button';button.onclick=()=>selectWord(link.term.id);
      row.append(button,el('span',link.count+' 段'));list.append(row);
    }
    const link=el('a','在田野筆記搜尋此詞','secondary');
    link.href='./notes.html?village='+current.slug+'&q='+encodeURIComponent(term.label);
    detail.replaceChildren(el('p','已選詞語','kicker'),el('h2',term.label),el('p','正文出現 '+Object.values(term.weights)[0]+' 次','term-frequency'),el('h3','相連詞語'),list,link);
    paint();
  }
  function overview() {
    selected=null;
    const words=el('div','','network-word-list');
    for(const item of nodes.values()){
      const choose=el('button',item.label);
      choose.type='button';choose.onclick=()=>selectWord(item.id);words.append(choose);
    }
    const children=[el('p',current.english,'kicker'),el('h2',current.village),el('p',current.summary)];
    if(current.limit)children.push(el('p',current.limit+' · '+current.paragraphs+' 段','corpus-limit'));
    detail.replaceChildren(...children,el('h3','選擇一個詞'),words);
    paint();
  }
  function makeNode(item) {
    const b=el('button','','graph-node');
    b.type='button';b.dataset.id=item.id;
    b.style.setProperty('--node-color',colors[(item.cluster-1)%colors.length]);
    b.style.setProperty('--node-size',Math.round(13+3.2*Math.sqrt(Object.values(item.weights)[0]))+'px');
    b.setAttribute('aria-label','詞語 '+item.label);
    b.append(el('span','','node-core'),el('span',item.label,'node-name'));
    b.addEventListener('click',()=>selectWord(item.id));
    b.addEventListener('pointerdown',e=>{
      if(e.button!==0)return;
      selectWord(item.id);
      drag={motion:motionFor(item),x:e.clientX-item.pos.x*graph.clientWidth,y:e.clientY-item.pos.y*graph.clientHeight};
      b.setPointerCapture(e.pointerId);b.classList.add('dragging');
    });
    b.addEventListener('pointermove',e=>{
      if(drag?.motion.id===item.id)move(drag.motion,e.clientX-drag.x,e.clientY-drag.y);
    });
    for(const event of ['pointerup','pointercancel','lostpointercapture']) b.addEventListener(event,()=>{if(drag?.motion.id===item.id){settle(drag.motion);drag=null;}b.classList.remove('dragging');});
    b.addEventListener('keydown',e=>{
      const shift={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if(!shift)return;
      e.preventDefault();selectWord(item.id);
      move(motionFor(item),item.pos.x*graph.clientWidth+shift[0]*9,item.pos.y*graph.clientHeight+shift[1]*9);
    });
    return b;
  }
  async function load() {
    const request=++sequence;
    current=villages.find(v=>v.slug===select.value);
    cancelAnimationFrame(settlement);
    network=null; drag=null;
    layer.replaceChildren();canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);
    get('graph-count').textContent='正在載入網絡';
    reset.disabled=true;
    const slug=current.slug;
    const url=new URL(location.href);url.searchParams.set('village',slug);history.replaceState(null,'',url);
    try{
      const response=await fetch('./assets/networks/'+slug+'.json');
      if(!response.ok)throw Error(response.status);
      const file=await response.json();
      if(request!==sequence)return;
      network=file.network;
      nodes=new Map(network.items.map(n=>[n.id,n]));
      parts=new Map(network.items.map(n=>[n.id,makeNode(n)]));
      layer.replaceChildren(...parts.values());
      get('graph-count').textContent=network.items.length+' 個詞語 · '+network.links.length+' 條連線';
      reset.disabled=false;
      selected=null;
      arrange();overview();
    }catch(error){
      if(request!==sequence)return;
      get('graph-count').textContent='未能載入網絡';
      detail.replaceChildren(el('p','可重新選擇村落，或載入此頁再試。'));
    }
  }
  select.addEventListener('change',load);
  reset.addEventListener('click',()=>{cancelAnimationFrame(settlement);arrange();overview();});
  graph.addEventListener('keydown',e=>{if(e.key==='Escape')overview();});
  new ResizeObserver(paint).observe(graph);
  load();
})();
