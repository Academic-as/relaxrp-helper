const $ = id => document.getElementById(id);
const FAV = '★ Избранное';
const MINE = 'Мои';
const COLORS = { white: ['Белый', '#ffffff'], purple: ['Фиолетовый', '#b45cff'], red: ['Красный', '#ff4545'], cyan: ['Голубой', '#22d3ee'], orange: ['Оранжевый', '#fb923c'], brown: ['Коричневый', '#b07a4a'], pink: ['Розовый', '#f472b6'], green: ['Зелёный', '#4ade80'], yellow: ['Жёлтый', '#fde047'], grey: ['Серый', '#9ca3af'], black: ['Чёрный', '#000000'], blue: ['Синий', '#3b82f6'] };
const load = (name, fallback) => { try { return JSON.parse(localStorage.getItem(name)) ?? fallback; } catch { return fallback; } };
const save = (name, value) => { try { localStorage.setItem(name, JSON.stringify(value)); } catch {} };

let favorites = new Set(load('favorites', []));
let values = load('values', {});
const chosen = {};
let custom = load('custom', []);
if (!Array.isArray(custom)) custom = [];
const all = () => COMMANDS.concat(custom);
let editing = null;
const tabs = [...new Set(COMMANDS.map(c => c.tab.startsWith('SCP-') ? 'SCP' : c.tab)), MINE, FAV];
let tab = tabs[0];
let humanRole = 'Все';
let selectedSCP = 'Все';
const key = c => c.id || c.tab + '|' + c.title;

function el(tag, props = {}) {
  return Object.assign(document.createElement(tag), props);
}

// Оборачивает текст после /rp или /me в тег цвета
const pageStyle = () => ({ color: $('color').value, hex: $('hex').value, flash: $('flash').checked });
const formStyle = () => ({ color: $('newColor').value, hex: $('newHex').value, flash: $('newFlash').checked });
function decorate(text, { color, hex, flash } = pageStyle()) {
  // уже раскрашенный текст не оборачиваем второй раз
  if ((!color && !flash) || /(?<!\\)\{[^{}]*\}/.test(text)) return text;
  const value = color === 'hex' ? hex : color;
  const tag = color === 'rainbow' ? '*' : (flash ? '!' : '') + (value ? value + ' ' : '');
  const [, command = '', rest] = text.match(/^(\/\S+\s+)?([\s\S]*)$/);
  return `${command}{${tag}${rest}}`;
}

// Показывает теги так, как они выглядят в чате
function paint(node, text) {
  const tags = /(?<!\\)\{(?:(\*)|(!)?(?:(#[0-9a-f]{6}|[a-z]+) )?)([^{}]*)\}/gi;
  const parts = [];
  let from = 0;
  for (const m of text.matchAll(tags)) {
    const [whole, rainbow, flash, name, body] = m;
    const color = name?.startsWith('#') ? name : COLORS[name?.toLowerCase()]?.[1];
    if (!rainbow && !flash && !color) continue;
    const span = el('span', { textContent: body, className: rainbow ? 'rainbow' : flash ? 'flash' : '' });
    if (!rainbow) span.style.color = color || COLORS.red[1];
    parts.push(text.slice(from, m.index), span);
    from = m.index + whole.length;
  }
  parts.push(text.slice(from));
  node.replaceChildren(...parts);
}

let timer;
function toast(text) {
  $('toast').textContent = text;
  $('toast').classList.add('show');
  clearTimeout(timer);
  timer = setTimeout(() => $('toast').classList.remove('show'), 2000);
}

function card(cmd) {
  const id = key(cmd);
  const box = el('div', { className: 'cmd' });
  const star = el('button', { className: 'star', textContent: '★', title: 'В избранное', ariaLabel: 'В избранное' });
  star.classList.toggle('on', favorites.has(id));
  star.addEventListener('click', () => {
    favorites.has(id) ? favorites.delete(id) : favorites.add(id);
    save('favorites', [...favorites]);
    render();
  });

  const choices = el('div', { className: 'choices' });
  const fields = el('div');
  const preview = el('button', { className: 'out', title: 'Нажмите, чтобы скопировать' });
  const button = el('button', { className: 'copy', textContent: '⧉ Копировать' });
  let inputs = [];

  const parts = () => cmd.variants[chosen[id] || 0].text.split('***');
  const result = () => parts().reduce((out, part, i) => out + (inputs[i - 1].value.trim() || '***') + part);
  const update = () => paint(preview, decorate(result(), cmd.style));
  const build = () => {
    [...choices.children].forEach((b, i) => b.classList.toggle('active', i === (chosen[id] || 0)));
    inputs = parts().slice(1).map((_, i) => {
      const placeholder = cmd.fields?.[i] || 'Введите текст';
      const input = el('input', { placeholder, ariaLabel: placeholder, value: values[id + i] || '' });
      input.addEventListener('input', () => {
        values[id + i] = input.value;
        save('values', values);
        input.classList.remove('error');
        update();
      });
      return input;
    });
    fields.replaceChildren(...inputs);
    update();
  };
  const copy = async () => {
    const empty = inputs.find(input => !input.value.trim());
    if (empty) {
      empty.classList.add('error');
      empty.focus();
      return toast('Заполните поле');
    }
    try {
      await navigator.clipboard.writeText(decorate(result(), cmd.style));
      const at = chosen[id] || 0;
      if (cmd.series && at < cmd.variants.length - 1) {
        chosen[id] = at + 1;
        build();
        toast(`Скопировано. Дальше: ${cmd.variants[at + 1].label}`);
      } else {
        if (cmd.series) { chosen[id] = 0; build(); }
        toast('Скопировано');
      }
    } catch {
      toast('Не удалось скопировать');
    }
  };

  if (cmd.variants.length > 1) {
    cmd.variants.forEach((v, i) => {
      const choice = el('button', { type: 'button', className: 'chip', textContent: v.label || `Вариант ${i + 1}` });
      choice.addEventListener('click', () => { chosen[id] = i; build(); });
      choices.append(choice);
    });
  }
  preview.addEventListener('click', copy);
  button.addEventListener('click', copy);

  const head = el('div', { className: 'head' });
  head.append(el('strong', { textContent: cmd.title }), star);
  box.append(head, choices, fields, preview);
  if (cmd.note) box.append(el('small', { className: 'note', textContent: 'ⓘ ' + cmd.note }));
  box.append(button);
  if (cmd.id) {
    const row = el('div', { className: 'row' });
    const edit = el('button', { className: 'chip', textContent: 'Изменить' });
    edit.addEventListener('click', () => startEdit(cmd));
    const remove = el('button', { className: 'chip', textContent: 'Удалить' });
    remove.addEventListener('click', () => {
      if (!confirm(`Удалить команду «${cmd.title}»?`)) return;
      custom = custom.filter(c => c.id !== cmd.id);
      save('custom', custom);
      render();
    });
    row.append(edit, remove);
    box.append(row);
  }
  build();
  return box;
}

const counts = () => ({ [MINE]: custom.length, [FAV]: all().filter(c => favorites.has(key(c))).length });

function render() {
  const query = $('search').value.trim().toLowerCase();
  let list;
  if (query) list = all().filter(c => JSON.stringify(c).toLowerCase().includes(query));
  else if (tab === FAV) list = all().filter(c => favorites.has(key(c)));
  else if (tab === 'SCP') list = all().filter(c => c.tab === 'SCP' || c.tab.startsWith('SCP-'));
  else list = all().filter(c => c.tab === tab);
  if (!query && tab === 'Люди') {
    list = list.filter(c => humanRole === 'Все' || c.group === humanRole);
  }
  if (!query && tab === 'SCP') {
    list = list.filter(c => {
      if (selectedSCP === 'Все') return true;
      if (selectedSCP === 'Общие') return c.tab === 'SCP';
      return c.tab === selectedSCP;
    });
  }

  const roleTabs = $('roleTabs');
  roleTabs.hidden = query !== '' || (tab !== 'Люди' && tab !== 'SCP');
  if (!roleTabs.hidden) {
    const options = tab === 'Люди'
      ? (() => {
          const roleOrder = ['Все', 'Общие', 'СПС', 'Медик', 'Психолог', 'СБ', 'Д-класс', 'ДЗ', 'ПХ', 'МОГ'];
          const people = all().filter(c => c.tab === 'Люди');
          const available = new Set(people.map(c => c.group));
          return roleOrder.filter(role => role === 'Все' || available.has(role)).map(role => ({
            name: role,
            count: role === 'Все'
              ? people.length
              : people.filter(c => c.group === role).length,
            active: humanRole === role,
            onClick: () => { humanRole = role; render(); }
          }));
        })()
      : (() => {
          const scps = all().filter(c => c.tab === 'SCP' || c.tab.startsWith('SCP-'));
          const names = ['Все', 'Общие', ...[...new Set(scps.map(c => c.tab).filter(name => name !== 'SCP'))].sort((a, b) => a.localeCompare(b, 'ru'))];
          return names.map(name => ({
            name,
            count: name === 'Все'
              ? scps.length
              : name === 'Общие'
                ? scps.filter(c => c.tab === 'SCP').length
                : scps.filter(c => c.tab === name).length,
            active: selectedSCP === name,
            onClick: () => { selectedSCP = name; render(); }
          }));
        })();
    roleTabs.setAttribute('aria-label', tab === 'Люди' ? 'Роли' : 'SCP');
    roleTabs.replaceChildren(...options.map(option => {
      const button = el('button', {
        className: 'role-tab' + (option.active ? ' active' : ''),
        textContent: `${option.name}${option.count ? ` · ${option.count}` : ''}`
      });
      button.type = 'button';
      button.setAttribute('aria-pressed', String(option.active));
      button.addEventListener('click', option.onClick);
      return button;
    }));
  }

  const groups = {};
  list.forEach(c => {
    const name = query || tab === FAV || tab === 'SCP'
      ? `${c.tab} · ${c.group || 'Разное'}`
      : c.group || 'Разное';
    (groups[name] ||= []).push(c);
  });
  $('grid').replaceChildren(...Object.entries(groups).flatMap(([name, items]) => {
    const grid = el('div', { className: 'grid' });
    grid.append(...items.map(card));
    return [el('h2', { className: 'group', textContent: name }), grid];
  }));
  const empty = { [FAV]: 'Нажмите ★ на карточке, чтобы добавить команду сюда', [MINE]: 'Своих команд пока нет. Создайте первую в форме выше' };
  $('status').textContent = list.length ? '' : !query && empty[tab] || 'Ничего не найдено';
  $('mine').hidden = query !== '' || tab !== MINE;
  const total = counts();
  [...$('tabs').children].forEach(b => {
    b.classList.toggle('active', !query && b.dataset.name === tab);
    const n = total[b.dataset.name];
    b.querySelector('small').textContent = n || '';
  });
}

$('tabs').replaceChildren(...tabs.map(name => {
  const button = el('button', { className: 'tab' + (name === MINE ? ' sep' : '') });
  button.append(el('span', { textContent: name }), el('small'));
  button.dataset.name = name;
  button.addEventListener('click', () => {
    tab = name;
    $('search').value = '';
    if (name === 'Люди') humanRole = 'Все';
    if (name === 'SCP') selectedSCP = 'Все';
    render();
  });
  return button;
}));
$('search').addEventListener('input', render);
document.addEventListener('keydown', e => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
  if (e.key === '/' && !typing) { e.preventDefault(); $('search').focus(); }
  if (e.key === 'Escape' && document.activeElement === $('search')) { $('search').value = ''; render(); }
});
$('clear').addEventListener('click', () => {
  values = {};
  save('values', values);
  render();
  toast('Все поля очищены');
});

const options = () => [
  new Option('Без цвета', ''),
  ...Object.entries(COLORS).map(([value, [label]]) => new Option(label, value)),
  new Option('Свой оттенок', 'hex'),
  new Option('Радуга', 'rainbow')];
['color', 'newColor', 'partColor'].forEach(id => $(id).append(...options()));
$('partColor').options[0].textContent = 'Покрасить выделенное…';
$('partColor').querySelector('[value=hex]').remove();

const style = load('style', {});
$('color').value = style.color || '';
$('hex').value = style.hex || '#d4af37';
$('flash').checked = !!style.flash;
function restyle() {
  $('hex').hidden = $('color').value !== 'hex';
  $('flash').disabled = $('color').value === 'rainbow';
  if ($('flash').disabled) $('flash').checked = false;
  save('style', { color: $('color').value, hex: $('hex').value, flash: $('flash').checked });
  render();
}
['color', 'hex', 'flash'].forEach(id => $(id).addEventListener('input', restyle));

// ---- вкладка «Мои»
const draft = () => `${$('newType').value} ${$('newText').value.trim().replace(/\s*\n\s*/g, ' ')}`.trim();
function preparePreview() {
  $('newHex').hidden = $('newColor').value !== 'hex';
  $('newFlash').disabled = $('newColor').value === 'rainbow';
  if ($('newFlash').disabled) $('newFlash').checked = false;
  const text = $('newText').value.trim() ? draft() : '/rp Здесь появится ваш текст';
  paint($('newPreview'), decorate(text, formStyle()));
  $('newRaw').textContent = decorate(text, formStyle());
}
$('create').addEventListener('input', preparePreview);

$('addField').addEventListener('click', () => {
  const field = $('newText');
  const { selectionStart: from, selectionEnd: to, value } = field;
  field.value = `${value.slice(0, from)}***${value.slice(to)}`;
  field.focus();
  field.setSelectionRange(from + 3, from + 3);
  preparePreview();
});
$('partColor').addEventListener('change', () => {
  const field = $('newText');
  const { selectionStart: from, selectionEnd: to, value } = field;
  const color = $('partColor').value;
  $('partColor').value = '';
  if (!color) return;
  if (from === to) return toast('Сначала выделите слово в тексте');
  const tag = color === 'rainbow' ? '*' : color + ' ';
  field.value = `${value.slice(0, from)}{${tag}${value.slice(from, to)}}${value.slice(to)}`;
  preparePreview();
});

function stopEdit() {
  editing = null;
  $('create').reset();
  $('formTitle').textContent = 'Новая команда';
  $('save').textContent = 'Сохранить команду';
  $('cancel').hidden = true;
  preparePreview();
}
function startEdit(cmd) {
  editing = cmd.id;
  const [, type = '', text = ''] = cmd.variants[0].text.match(/^(\/(?:rp|me|do)\b)?\s*([\s\S]*)$/);
  $('newTitle').value = cmd.title;
  $('newType').value = type;
  $('newText').value = text;
  $('newColor').value = cmd.style?.color || '';
  $('newHex').value = cmd.style?.hex || '#d4af37';
  $('newFlash').checked = !!cmd.style?.flash;
  $('formTitle').textContent = 'Изменить команду';
  $('save').textContent = 'Сохранить изменения';
  $('cancel').hidden = false;
  preparePreview();
  $('create').scrollIntoView({ behavior: 'smooth', block: 'center' });
}
$('cancel').addEventListener('click', stopEdit);

$('create').addEventListener('submit', e => {
  e.preventDefault();
  const title = $('newTitle').value.trim();
  const text = draft();
  if (!title || !$('newText').value.trim()) return toast('Укажите название и текст');
  const own = formStyle();
  const entry = { id: editing || 'my-' + Date.now(), style: own.color || own.flash ? own : undefined, tab: MINE, group: 'Мои команды', title, variants: [{ text }] };
  custom = editing ? custom.map(c => c.id === editing ? entry : c) : [...custom, entry];
  save('custom', custom);
  toast(editing ? 'Изменения сохранены' : 'Команда сохранена');
  stopEdit();
  render();
});

$('export').addEventListener('click', async () => {
  if (!custom.length) return toast('Пока нечего экспортировать');
  try {
    await navigator.clipboard.writeText(JSON.stringify(custom));
    toast('Команды скопированы');
  } catch {
    toast('Не удалось скопировать');
  }
});
$('import').addEventListener('click', () => {
  const raw = prompt('Вставьте команды, скопированные кнопкой «Экспорт»:');
  if (!raw) return;
  try {
    const items = JSON.parse(raw);
    const known = new Set(['', 'hex', 'rainbow', ...Object.keys(COLORS)]);
    const clean = items.filter(c => typeof c.title === 'string' && typeof c.variants?.[0]?.text === 'string').map((c, i) => ({
      id: 'my-' + Date.now() + '-' + i,
      tab: MINE,
      group: 'Мои команды',
      title: c.title.slice(0, 60),
      variants: [{ text: c.variants[0].text.slice(0, 320) }],
      style: c.style && known.has(c.style.color) ? { color: c.style.color, hex: /^#[0-9a-f]{6}$/i.test(c.style.hex) ? c.style.hex : '#d4af37', flash: !!c.style.flash } : undefined
    }));
    if (!clean.length) throw new Error();
    custom = [...custom, ...clean];
    save('custom', custom);
    render();
    toast(`Добавлено команд: ${clean.length}`);
  } catch {
    toast('Не получилось прочитать команды');
  }
});

preparePreview();
restyle();
