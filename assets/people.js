(() => {
  const people = window.PEOPLE;
  const villages = window.VILLAGES;
  const get = id => document.getElementById(id);
  const q = get('person-query'), village = get('people-village'), source = get('people-source');
  const params = new URLSearchParams(location.search);
  function el(tag, text, className) {
    const n = document.createElement(tag);
    if (text) n.textContent = text;
    if (className) n.className = className;
    return n;
  }
  for (const v of villages) village.add(new Option(v.village, v.slug), village.options.length - 1);
  for (const s of [...new Set(people.map(p => p.code))]) source.add(new Option(s,s));
  q.value = params.get('q') || '';
  if ([...village.options].some(o => o.value === params.get('village'))) village.value = params.get('village');
  if ([...source.options].some(o => o.value === params.get('source'))) source.value = params.get('source');

  function card(person) {
    const article = el('article','','note-card person-card');
    const title = el('h2',person.name);
    const meta = el('p',person.place + ' · ' + person.kind,'person-meta');
    const cite = el('p',person.code + ' · 第 ' + person.pages + ' 頁','person-cite');
    const tags = el('ul','','chips');
    for (const term of person.keywords) tags.append(el('li',term));
    article.append(title,meta,cite,tags);
    if (person.available) {
      const link = el('a','查看同頁筆記（'+person.available+'）','entry-action');
      const search = new URLSearchParams({person:person.id});
      if (person.village) search.set('village',person.village);
      link.href = './notes.html?' + search;
      article.append(link);
    } else {
      article.append(el('p','可循上方頁碼查閱原稿。','data-footnote'));
    }
    return article;
  }
  function render() {
    const words = q.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const results = people.filter(p => {
      if (village.value && (p.village || 'unknown') !== village.value) return false;
      if (source.value && p.code !== source.value) return false;
      const text = [p.name,...p.aliases,p.place,p.code,...p.keywords].join(' ').toLocaleLowerCase();
      return words.every(w => text.includes(w));
    });
    const url = new URL(location.href); url.search = '';
    for (const [k,v] of [['q',q.value.trim()],['village',village.value],['source',source.value]]) {
      if (v) url.searchParams.set(k,v);
    }
    history.replaceState(null,'',url);
    get('people-count').textContent = results.length + ' 筆人物索引';
    get('people-results').replaceChildren(...(results.length ? results.map(card) : [el('p','沒有符合的人物。可改用稱呼或移除篩選。','empty-result')]));
  }
  q.addEventListener('input',render);
  village.addEventListener('change',render);
  source.addEventListener('change',render);
  get('reset-people').addEventListener('click',() => {q.value=''; village.value=''; source.value=''; render(); q.focus();});
  render();
})();
