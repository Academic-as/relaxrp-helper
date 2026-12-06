const $ = id => document.getElementById(id);
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);
const norm = s => s.toLowerCase().replaceAll('ё', 'е');
const isRules = document.body.dataset.page === 'rules';

const SECTIONS = ['Общие', 'Понятия', 'Чат', 'Строительство', 'Уточнения', 'Поимка SCP', 'Игра за SCP', 'Запросы', 'Профессии'];
const PROFESSIONS = 'Общие правила профессий';
const section = r => r.title === PROFESSIONS ? 'Профессии' : SECTIONS[Number((r.title.match(/^(\d)\./) || [])[1] || 0)];
const SKIP = ['Правила Relax | SCP RP', 'Основной свод правил сервера RelaxRP', 'Правила администрации', 'Правила медиа-партнеров'];
RULES.forEach(r => { r.lines = r.lines.filter(l => !SKIP.includes(l[1])); });
RULES.forEach(r => { if (r.title === PROFESSIONS) r.tab = 'Правила'; });
const data = RULES.filter(r => (r.tab === 'Правила') === isRules);
const tabOf = r => isRules ? section(r) : r.tab;
const tabs = [...new Set(data.map(tabOf))];
let tab = tabs[0];
let title = '';

// Делит текст роли на тематические карточки, сам текст не меняется
function blocks(rule, full) {
  if (!full && CURATED[rule.title]) return CURATED[rule.title].map(([name, lines]) => [name, lines.map(text => [-1, text])]);
  const result = new Map();
  let heading = '';
  let current = '';
  const add = (name, line) => {
    if (!result.has(name)) result.set(name, []);
    result.get(name).push(line);
    current = name;
  };
  rule.lines.forEach(([level, raw]) => {
    const text = raw.replace(/^\d{1,2}\. /, '');
    const head = text.match(/^(RP правила|NonRP правила|Правила поимки[^:]*|\d уровень):?$/);
    if (head) { heading = head[1].startsWith('Правила поимки') ? 'Ловля' : head[1]; current = heading; return; }
    if (/^(Возможно|Невозможно|Запрещено ликвидировать|Только ликвидировать)/.test(text)) return add('Содержание', [-1, text]);
    if (/^(Наказание|За НПП)/.test(text)) return add('Наказание', [-1, text]);
    if (heading) return add(heading, [level, text]);
    if (!/^\d{1,2}\. /.test(raw) && current) return add(current, [level, text]);
    const name = /запрашивать|запросить/i.test(text) ? 'Запросы'
      : /контракт/i.test(text) ? 'Контракт'
      : /^(Вам |Вы )?(строго )?(запрещено|не можете|не допускаете|слишком слабы|обязаны избегать)/i.test(text) ? 'Запреты и ограничения'
      : /сил[ыау]|нападать|атаковать|причинить вред/i.test(text) ? 'Силы и нападение'
      : /\/rp|отыгр/i.test(text) ? 'Отыгровка'
      : 'Основное';
    add(name, [level, text]);
  });
  return [...result];
}

const STYLES = [
  ['no', '(?<![а-яё])(?:строго )?(?:запрещ(?:ено|ается|ен|ена|ены)|нельзя|не можете|не могут|не может|не допуска(?:ется|ете)|невозможно(?: [а-яё]+)?)(?![а-яё])'],
  ['yes', '(?<![а-яё])(?:разрешено|разрешается|дозволено|можете|возможно(?: вернуть в КС| ликвидировать)?)(?![а-яё])'],
  ['note', '(?<![а-яё])(?:исключени[еяю]|примечание|обязан[аы]?|обязательно)(?![а-яё])'],
  ['time', '\\d+(?:-\\d+)? (?:минут[аы]?|секунд[аы]?|час(?:а|ов)?|дн(?:ей|я)|день)(?![а-яё])'],
  ['cmd', '(?<![\\wа-яё])/(?:rp|me|roll|try|advert|doorbust)(?![\\w])'],
  ['scp', 'SCP-\\d{3,4}(?:-(?:RX|TG|X|\\d))*']
];
const PATTERN = new RegExp(STYLES.map(s => `(${s[1]})`).join('|'), 'giu');

function mark(node, text, query) {
  let from = 0;
  if (query) {
    const low = norm(text);
    for (let at = low.indexOf(query); at !== -1; at = low.indexOf(query, from)) {
      node.append(text.slice(from, at), el('mark', { textContent: text.slice(at, at + query.length) }));
      from = at + query.length;
    }
  }
  node.append(text.slice(from));
}

function highlight(node, text, query) {
  let from = 0;
  for (const match of text.matchAll(PATTERN)) {
    mark(node, text.slice(from, match.index), query);
    const span = el('span', { className: 'hl-' + STYLES[match.slice(1).findIndex(Boolean)][0] });
    mark(span, match[0], query);
    node.append(span);
    from = match.index + match[0].length;
  }
  mark(node, text.slice(from), query);
}

function card(name, lines, query) {
  const box = el('article', { className: 'card' });
  const head = el('h2');
  const number = isRules && name.match(/^(\d(?:\.\d+)?)\.? (.*)$/);
  if (number) {
    head.append(el('span', { className: 'num', textContent: number[1] }));
    highlight(head, number[2], query);
  } else {
    highlight(head, name === PROFESSIONS ? 'Кто кем управляет' : name, query);
  }
  const list = el('ul');
  let table;
  let nested = false;
  let note = false;
  lines.forEach(([level, text]) => {
    // строки таблиц из правил
    if (text.includes(' | ')) {
      if (!table) {
        table = el('table');
        const wrap = el('li', { className: 'plain' });
        wrap.append(table);
        list.append(wrap);
        box.classList.add('wide');
      }
      const row = table.insertRow();
      text.split(' | ').forEach(value => highlight(row.insertCell(), value, query));
      return;
    }
    table = null;
    const item = el('li');
    const subheading = text.length < 40 && !/[.;:!?,)]$/.test(text);
    const inList = nested && /[;,.]$/.test(text);
    const dash = /^[—-]\s/.test(text);
    note = /Примечание\s*:?$/.test(text) || (note && dash);
    const depth = level > 0 ? level : (note && dash) || inList || /^[a-zа-яё]/.test(text) ? 1 : 0;
    nested = /:$/.test(text) || (inList && /[;,]$/.test(text));
    if (subheading && lines.length > 3) item.classList.add('label');
    if (depth) { item.style.marginLeft = `${depth * 18}px`; item.classList.add('sub'); }
    if (/^(Наказание|За НПП)/.test(text)) item.classList.add('warn');
    if (/^[—-]?\s*(Примечание|Исключени[ея])\s*:?$/.test(text)) item.classList.add('label');
    // перечень номеров SCP показываем метками
    const scp = !query && text.match(/^(.*SCP: )((?:\d{3,4}(?:-[\w]+)*, )+\d{3,4}(?:-[\w]+)*)(.*)$/);
    if (scp) {
      const chips = el('span', { className: 'chips' });
      chips.append(...scp[2].split(', ').map(n => el('span', { className: 'badge', textContent: 'SCP-' + n })));
      highlight(item, scp[1].trimEnd(), '');
      item.append(chips);
      highlight(item, scp[3].replace(/^\./, ''), '');
    } else {
      highlight(item, text.replace(/^[—-]\s*/, ''), query);
    }
    list.append(item);
  });
  box.append(head, list);
  return box;
}

function button(text, className, onClick) {
  const b = el('button', { className, textContent: text });
  b.addEventListener('click', onClick);
  return b;
}

function group(label, cards) {
  const grid = el('div', { className: 'rules' });
  grid.append(...cards);
  return label ? [el('h3', { className: 'group', textContent: label }), grid] : [grid];
}

const GROUPS = {
  'Персонал комплекса': ['Д-класс', 'Обслуживающий', 'Научный', 'Охрана', 'Управление'],
  'Группировки': ['МОГ', 'ПХ', 'ДЗ'],
  'SCP-объекты': ['SAFE', 'EUCLID', 'KETER', 'APOLLYON']
};
let favorites = new Set();
try { favorites = new Set(JSON.parse(localStorage.getItem('favoriteRoles') || '[]')); } catch {}
const opened = new Set();

function toggleFavorite(name) {
  favorites.has(name) ? favorites.delete(name) : favorites.add(name);
  try { localStorage.setItem('favoriteRoles', JSON.stringify([...favorites])); } catch {}
  render();
}

function roleLink(r, query) {
  const name = r.title.startsWith('Общее:') ? 'Общие правила класса' : r.title;
  return button(name, 'role' + (!query && r.title === title ? ' active' : ''), () => {
    title = r.title;
    tab = r.tab;
    $('search').value = '';
    $('menu').classList.remove('open');
    render();
    window.scrollTo({ top: 0 });
  });
}

function sidebar(query) {
  const nodes = [el('h3', { textContent: '★ Избранное' })];
  const starred = data.filter(r => favorites.has(r.title));
  nodes.push(...starred.map(r => roleLink(r, query)));
  if (!starred.length) nodes.push(el('small', { className: 'muted', textContent: 'Нажмите ★ у названия роли' }));
  Object.entries(GROUPS).forEach(([label, classes]) => {
    nodes.push(el('h3', { textContent: label }));
    classes.forEach(name => {
      const box = el('details', { open: opened.has(name) });
      box.addEventListener('toggle', () => box.open ? opened.add(name) : opened.delete(name));
      box.append(el('summary', { textContent: name }), ...data.filter(r => r.tab === name).map(r => roleLink(r, query)));
      nodes.push(box);
    });
  });
  $('menu').replaceChildren(...nodes);
}

function heading(rule) {
  const on = favorites.has(rule.title);
  const star = button(on ? '★ В избранном' : '☆ В избранное', 'chip fav' + (on ? ' active' : ''), () => toggleFavorite(rule.title));
  const box = el('div', { className: 'role-head' });
  box.append(el('h2', { textContent: rule.title }), el('span', { className: 'badge', textContent: rule.tab }), star);
  return box;
}

function render() {
  const query = norm($('search').value.trim());
  const inTab = data.filter(r => tabOf(r) === tab);
  if (!inTab.some(r => r.title === title)) title = inTab[0].title;

  if (isRules) {
    $('menu').replaceChildren(el('h3', { textContent: 'Разделы' }), ...tabs.map(name =>
      button(name, 'role' + (!query && name === tab ? ' active' : ''), () => {
        tab = name;
        title = '';
        $('search').value = '';
        $('menu').classList.remove('open');
        render();
        window.scrollTo({ top: 0 });
      })));
  } else {
    opened.add(tab);
    sidebar(query);
  }

  let found = 0;
  let content;
  if (query) {
    content = data.flatMap(r => {
      const hits = norm(r.title + '\n' + r.lines.map(l => l[1]).join('\n')).includes(query);
      if (!hits) return [];
      found++;
      return group(isRules ? '' : `${tabOf(r)} · ${r.title}`, isRules
        ? [card(r.title, r.lines, query)]
        : blocks(r).map(([name, lines]) => card(name, lines, query)));
    });
  } else if (isRules) {
    content = [el('div', { className: 'role-head' }), ...group('', inTab.map(r => card(r.title, r.lines)))];
    content[0].append(el('h2', { textContent: tab }));
  } else {
    const rule = inTab.find(r => r.title === title);
    content = [heading(rule), ...group('', blocks(rule).map(([name, lines]) => card(name, lines)))];
    if (CURATED[rule.title]) {
      const full = el('details', { className: 'full' });
      full.append(el('summary', { textContent: 'Полный текст из правил' }), ...group('', blocks(rule, true).map(([name, lines]) => card(name, lines))));
      content.push(full);
    }
  }
  $('content').replaceChildren(...content);
  $('status').textContent = query ? (found ? `Найдено разделов: ${found}` : 'Ничего не найдено') : '';
}

$('search').addEventListener('input', render);
$('toggle').addEventListener('click', () => $('menu').classList.toggle('open'));
document.addEventListener('keydown', e => {
  if (e.key === '/' && document.activeElement !== $('search')) { e.preventDefault(); $('search').focus(); }
  if (e.key === 'Escape') { $('search').value = ''; render(); }
});
render();
