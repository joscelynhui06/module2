(() => {
  const villages = window.VILLAGES;
  const {groups, records} = window.FIELD_INDEX;
  const get = id => document.getElementById(id);
  const viewport = get('map-view');
  const world = get('map-world');
  const filter = get('map-theme');
  const controls = ['zoom-in', 'zoom-out', 'zoom-reset'].map(get);
  const params = new URLSearchParams(location.search);
  const linked = params.has('matches') ? new Set(params.get('matches').split(',').filter(Boolean)) : null;
  let active = villages.find(v => v.slug === params.get('village')) || villages.find(v => linked?.has(v.slug)) || villages[0];
  let zoom = 1, x = 0, y = 0, drag;
  function make(tag, text, cls) {
    const el = document.createElement(tag); el.textContent = text;
    if (cls) el.className = cls; return el;
  }
  for (const [i, group] of groups.entries()) filter.add(new Option(group.label, i));
  for (const v of villages) {
    const item = make('button', v.village);
    const pin = make('button', '', 'map-pin ' + v.label);
    item.type = pin.type = 'button';
    item.dataset.village = pin.dataset.village = v.slug;
    pin.dataset.short = Boolean(v.limit);
    pin.setAttribute('aria-label', '查看' + v.village);
    pin.style.left = v.location.x + '%';
    pin.style.top = v.location.y + '%';
    pin.append(make('span', '', 'pin-shape'), make('span', v.village, 'pin-label'));
    for (const el of [item,pin]) el.addEventListener('click', () => { active = v; render(); });
    get('village-list').append(item);
    get('map-markers').append(pin);
  }
  function map() {
    const w = viewport.clientWidth, h = viewport.clientHeight;
    x = Math.min(0, Math.max(w * (1 - zoom), x));
    y = Math.min(0, Math.max(h * (1 - zoom), y));
    world.style.transform = `translate(${x}px,${y}px) scale(${zoom})`;
    viewport.style.setProperty('--zoom', zoom);
    viewport.classList.toggle('zoomed', zoom > 1);
    controls[0].disabled = zoom >= 3;
    controls[1].disabled = controls[2].disabled = zoom <= 1;
  }
  function center() {
    x = viewport.clientWidth * (.5 - zoom * active.location.x / 100);
    y = viewport.clientHeight * (.5 - zoom * active.location.y / 100);
    map();
  }
  function render() {
    let matches = linked;
    if (filter.value !== '') {
      const options = new Set(groups[+filter.value].options.map(o => o.id));
      matches = new Set(records.filter(r => r.tags.some(t => options.has(t))).map(r => r.village));
    }
    get('map-match').textContent = matches ? `${matches.size} 條村符合` : '';
    for (const button of document.querySelectorAll('[data-village]')) {
      button.setAttribute('aria-pressed', button.dataset.village === active.slug);
      button.classList.toggle('no-match', Boolean(matches && !matches.has(button.dataset.village)));
    }
    const v = active;
    const tags = make('ul','', 'chips');
    for (const word of v.keywords) tags.append(make('li', word.term + ' ' + word.count));
    const pairs = make('ul','', 'pairs');
    for (const pair of v.pairs) pairs.append(make('li', pair.core + '／' + pair.partner + ' ' + pair.count));
    const actions = make('div','', 'card-footer');
    const notes = make('a', '查看田野筆記','primary');
    const search = new URLSearchParams({village:v.slug});
    if (filter.value !== '') search.set('theme',filter.value);
    notes.href = './notes.html?' + search;
    const network = make('a', '查看詞語網絡','source');
    network.href = './networks.html?village=' + v.slug;
    actions.append(notes, network);
    const elements = [make('p',v.theme,'kicker'), make('h3',v.village), make('p',v.english,'english'),make('p',v.summary,'description')];
    if(v.limit) elements.push(make('p',v.limit + ' · ' + v.paragraphs + ' 段','corpus-limit'));
    get('village-detail').replaceChildren(...elements,make('p','關鍵詞 · Keywords','small-label'),tags,make('p','共現詞 · Collocates','small-label'),pairs,actions);
  }
  filter.addEventListener('change',render);
  controls.forEach((b,i)=>b.addEventListener('click', () => {
    zoom = i === 2 ? 1 : Math.max(1,Math.min(3,zoom + (i === 0 ? .5 : -.5))); center();
  }));
  viewport.addEventListener('pointerdown', e => {
    if (zoom === 1 || e.target.closest('button') || e.button !== 0) return;
    drag = [e.clientX-x,e.clientY-y]; viewport.setPointerCapture(e.pointerId);
  });
  viewport.addEventListener('pointermove', e => {if(drag){x=e.clientX-drag[0];y=e.clientY-drag[1];map();}});
  for(const ev of ['pointerup','pointercancel','lostpointercapture']) viewport.addEventListener(ev,()=>drag=null);
  new ResizeObserver(center).observe(viewport);
  render(); map();
})();
