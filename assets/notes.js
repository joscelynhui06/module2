(() => {
  const { groups, records } = window.FIELD_INDEX;
  const villages = window.VILLAGES;
  const get = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const villageLabels = new Map(villages.map(v => [v.slug, v.village]));
  const options = new Map(groups.flatMap((g, i) => g.options.map(o => [String(o.id), { ...o, group: String(i) }])));
  const kinds = [...new Set(records.map(r => r.type))].sort((a,b) => a === '未標明' ? 1 : b === '未標明' ? -1 : a.localeCompare(b,'zh-HK'));
  const sources = [...new Set(records.map(r => r.code))].sort();
  const labels = {
    village: villageLabels,
    theme: new Map(groups.map((g,i) => [String(i),g.label])),
    topic: new Map([...options].map(([k,v]) => [k,v.label])),
    type: new Map(kinds.map(k => [k,k])),
    source: new Map(sources.map(k => [k,k])),
  };
  const state = Object.fromEntries(Object.keys(labels).map(k => [k,new Set(params.getAll(k).filter(v=>labels[k].has(v)))]));
  const keywordInput = get('query');
  keywordInput.value = params.get('q') || '';
  let limit = 12;
  const widgets = [];
  const people = window.PEOPLE;
  let person = people.find(p => p.id === params.get('person'));
  function pageSet(text) {
    const pages = new Set();
    for (const match of text.matchAll(/\d+(?:\s*[-–—至]\s*\d+)?/g)) {
      const bounds = match[0].split(/\s*[-–—至]\s*/).map(Number);
      for (let n = bounds[0]; n <= bounds.at(-1); n++) pages.add(n);
    }
    return pages;
  }
  function samePages(record) {
    if (!person) return true;
    if (record.code !== person.code) return false;
    const expected = pageSet(person.pages);
    return [...pageSet(record.reference.split(' · ').at(-1))].some(page => expected.has(page));
  }
  const keywords = ['神位','木箱','工程','分家','祖屋','村長','侯王','伯公'];
  const words = () => [...new Set(keywordInput.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean))];
  function element(tag, text, cls) {
    const el = document.createElement(tag);
    el.textContent = text ?? '';
    if (cls) el.className=cls;
    return el;
  }
  function button(text, onClick, cls) {
    const el = element('button',text,cls); el.type='button'; el.addEventListener('click',onClick); return el;
  }
  function control(target, dimension, key, title) {
    const item = element('label','', 'filter-option');
    const box = document.createElement('input'); box.type='checkbox';
    box.addEventListener('change', () => update(dimension,key,box.checked));
    const count = element('small','');
    item.append(box,element('span',title),count); target.append(item);
    widgets.push({dimension,key,box,count});
  }
  for (const [key,title] of villageLabels) control(get('villages-filter'),'village',key,title);
  for (const [i,group] of groups.entries()) {
    const key = String(i), drawer=element('details','','theme-drawer');
    const count=element('small','');
    const summary=element('summary','');
    summary.append(element('span',group.label),count);
    drawer.append(summary);
    const choices=element('div','','filter-choices');
    control(choices,'theme',key,'整組主題');
    for(const o of group.options) control(choices,'topic',String(o.id),o.label);
    drawer.append(choices);
    get('themes-filter').append(drawer);
    widgets.push({dimension:'theme',key,count});
    drawer.open=state.theme.has(key)||group.options.some(o=>state.topic.has(String(o.id)));
  }
  for(const kind of kinds) control(get('types-filter'),'type',kind,kind);
  for(const code of sources) control(get('sources-filter'),'source',code,code);
  get('more-filters').open=Boolean(state.type.size + state.source.size);
  for (const key of keywords) {
    const chip=button(key,()=>{
      const list=new Set(words());
      if(list.has(key)) list.delete(key); else list.add(key);
      keywordInput.value=[...list].join(' ');
      refresh();
    },'word-chip');
    chip.dataset.word=key; get('quick-words').append(chip);
  }
  function update(dimension,key,checked) {
    if(checked) state[dimension].add(key); else state[dimension].delete(key);
    if(checked && dimension==='theme') {
      for(const option of groups[+key].options)state.topic.delete(String(option.id));
    }
    if(checked && dimension==='topic')state.theme.delete(options.get(key).group);
    refresh();
  }
  function wantedTopics() {
    return new Set([...state.topic].map(Number).concat([...state.theme].flatMap(i=>groups[+i].options.map(o=>o.id))));
  }
  function match(r, omit, query, topics) {
    return samePages(r) && (omit==='village'||!state.village.size||state.village.has(r.village))
      && (omit==='type'||!state.type.size||state.type.has(r.type))
      && (omit==='source'||!state.source.size||state.source.has(r.code))
      && (omit==='theme'||omit==='topic'||!topics.size||r.tags.some(t=>topics.has(t)))
      && query.every(w=>r.text.toLocaleLowerCase().includes(w));
  }
  function matchesOption(r,dimension,key) {
    if(dimension==='theme')return r.tags.some(t=>options.get(String(t)).group===key);
    if(dimension==='topic')return r.tags.includes(Number(key));
    if(dimension==='source')return r.code===key;
    return r[dimension]===key;
  }
  function card(r) {
    const article=element('article','','note-card');
    const header=element('div','','note-meta');
    header.append(element('h3',villageLabels.get(r.village)),element('span',r.reference),element('span',r.type,'record-type'));
    const quote=element('blockquote',r.text);
    const tags=element('div','','result-tags');
    for(const i of r.tags) {
      const key=String(i);
      const tag=button(options.get(key).label,()=>update('topic',key,!state.topic.has(key)),'tag-button');
      tag.setAttribute('aria-pressed',state.topic.has(key)); tags.append(tag);
    }
    article.append(header,quote,tags);
    return article;
  }
  function render() {
    const query=words(),topics=wantedTopics();
    const results=records.filter(r=>match(r,'',query,topics));
    get('result-count').textContent=`${results.length} 段筆記`;
    const active=[];
    if (person) {
      const chip=button(person.name+'｜同頁 ×',()=>{person=undefined;refresh();},'active-chip');
      chip.setAttribute('aria-label','移除人物頁碼 '+person.name);
      active.push(chip);
    }
    for(const [name,set] of Object.entries(state))for(const key of set){
      const chip=button(labels[name].get(key)+' ×',()=>update(name,key,false),'active-chip');
      chip.setAttribute('aria-label','移除 '+labels[name].get(key)); active.push(chip);
    }
    for(const key of query){
      const chip=button(key+' ×',()=>{keywordInput.value=words().filter(v=>v!==key).join(' ');refresh();},'active-chip');
      chip.setAttribute('aria-label','移除關鍵詞 '+key); active.push(chip);
    }
    get('applied').replaceChildren(...active);
    for(const chip of get('quick-words').children)chip.setAttribute('aria-pressed',query.includes(chip.dataset.word));
    for(const w of widgets) {
      if(w.box)w.box.checked=state[w.dimension].has(w.key);
      const count=records.filter(r=>match(r,w.dimension,query,topics)&&matchesOption(r,w.dimension,w.key)).length;
      w.count.textContent=String(count);
    }
    const output=get('results');
    if(results.length)output.replaceChildren(...results.slice(0,limit).map(card));
    else output.replaceChildren(element('p','沒有符合的筆記。可以移除一個條件或改用其他詞語。','empty-result'));
    get('show-more').hidden=results.length<=limit;
    get('show-more').textContent='顯示更多（尚有 '+Math.max(0,results.length-limit)+' 段）';
    get('show-map').href='./map.html?matches='+encodeURIComponent([...new Set(results.map(r=>r.village))].join(','))+'#explore';
  }
  function refresh() {
    limit=12;
    const url=new URL(location.href);
    url.search='';
    for(const [k,set] of Object.entries(state))for(const v of set)url.searchParams.append(k,v);
    if(words().length)url.searchParams.set('q',words().join(' '));
    if(person)url.searchParams.set('person',person.id);
    history.replaceState(null,'',url);
    render();
  }
  get('clear').addEventListener('click',()=>{for(const set of Object.values(state))set.clear();keywordInput.value='';person=undefined;refresh();});
  get('keyword-form').addEventListener('submit',e=>{e.preventDefault();refresh();});
  keywordInput.addEventListener('input',refresh);
  get('show-more').addEventListener('click',()=>{limit+=12;render();});
  render();
})();
