const $ = id => document.getElementById(id);
const STORAGE_KEY = 'outfitterModels';
const READY_MODELS = [];

function loadModels() {
  try {
    const models = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(models) ? models.filter(model =>
      model && typeof model.id === 'string' &&
      typeof model.title === 'string' &&
      typeof model.url === 'string'
    ) : [];
  } catch {
    return [];
  }
}

function saveModels(value = models) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    return true;
  } catch {
    showToast('Не удалось сохранить: хранилище браузера недоступно или заполнено');
    return false;
  }
}

function safeWebUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
  } catch {
    return '';
  }
}

function element(tag, props = {}) {
  return Object.assign(document.createElement(tag), props);
}

function copyTextFallback(text) {
  const field = element('textarea', { value: text });
  field.setAttribute('readonly', '');
  field.style.position = 'fixed';
  field.style.opacity = '0';
  document.body.append(field);
  field.select();
  const copied = document.execCommand('copy');
  field.remove();
  return copied;
}

let models = loadModels();
let toastTimer;
let category = 'mine';
let selectedRole = '';
let editingModelId = null;

function normalizeText(value) {
  return String(value || '').trim().toLocaleLowerCase('ru').replace(/ё/g, 'е');
}

function showToast(message) {
  $('toast').textContent = message;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 2500);
}

function modelCard(model, removable) {
  const card = element('article', { className: 'model-card' });
  const imageUrl = safeWebUrl(model.image);
  const imageBox = element('div', { className: 'model-image' });
  if (imageUrl) {
    const image = element('img', { src: imageUrl, alt: `Превью: ${model.title}`, loading: 'lazy' });
    image.addEventListener('error', () => {
      image.remove();
      imageBox.textContent = 'Превью недоступно';
    }, { once: true });
    imageBox.append(image);
  } else {
    imageBox.textContent = 'Нет превью';
  }

  const details = element('div', { className: 'model-details' });
  details.append(element('h2', { textContent: model.title }));
  const role = typeof model.role === 'string' ? model.role.trim() : '';
  const metadata = element('div', { className: 'model-metadata' });
  if (role) metadata.append(element('span', { className: 'model-role', textContent: role }));
  if (model.nsfw === true) {
    const warning = element('span', {
      className: 'model-nsfw-badge',
      textContent: 'NSFW',
      tabIndex: 0
    });
    const warningText = 'NSFW: модель можно раздеть или она может быть изначально раздетой. Просматривайте на свой страх и риск.';
    warning.setAttribute('aria-label', warningText);
    warning.dataset.tooltip = warningText;
    metadata.append(warning);
  }
  if (metadata.children.length) details.append(metadata);
  const description = typeof model.description === 'string' ? model.description.trim() : '';
  if (description) details.append(element('p', { className: 'model-description', textContent: description }));
  if (Number.isFinite(model.size) && model.size >= 0) {
    details.append(element('p', { className: 'model-size', textContent: `Размер: ${model.size} МБ` }));
  } else {
    details.append(element('p', { className: 'model-size muted', textContent: 'Размер не указан' }));
  }

  const link = element('a', {
    className: 'btn model-link',
    href: safeWebUrl(model.url),
    target: '_blank',
    rel: 'noopener noreferrer',
    textContent: 'Открыть в Workshop ↗'
  });
  const actions = element('div', { className: 'model-actions' });
  actions.append(link);
  if (removable) {
    const edit = element('button', { className: 'chip', type: 'button', textContent: 'Изменить' });
    edit.addEventListener('click', () => startModelEdit(model));
    const copy = element('button', { className: 'chip', type: 'button', textContent: 'Копировать ссылку' });
    copy.addEventListener('click', async () => {
      const url = safeWebUrl(model.url);
      if (!url) return showToast('Не удалось скопировать: ссылка модели некорректна');
      try {
        await navigator.clipboard.writeText(url);
      } catch {
        if (!copyTextFallback(url)) return showToast('Не удалось скопировать ссылку');
      }
      showToast('Ссылка скопирована');
    });
    const remove = element('button', { className: 'chip', type: 'button', textContent: 'Удалить' });
    remove.addEventListener('click', () => {
      if (!confirm(`Удалить модель «${model.title}» из этого браузера?`)) return;
      models = models.filter(item => item.id !== model.id);
      if (saveModels()) render();
    });
    actions.append(edit, copy, remove);
  }
  details.append(actions);
  card.append(imageBox, details);
  return card;
}

function render() {
  const ready = category === 'ready';
  const list = ready ? READY_MODELS : models;
  const query = normalizeText($('modelSearch').value);
  const roles = new Map();
  list.forEach(model => {
    const label = typeof model.role === 'string' ? model.role.trim() : '';
    const key = normalizeText(label);
    if (key) {
      const current = roles.get(key);
      roles.set(key, { label: current?.label || label, count: (current?.count || 0) + 1 });
    }
  });
  if (selectedRole && !roles.has(selectedRole)) selectedRole = '';
  const filtered = list.filter(model =>
    (!selectedRole || normalizeText(model.role) === selectedRole) &&
    (!query || normalizeText(`${model.title} ${model.role || ''} ${model.description || ''}`).includes(query))
  );

  $('myModels').hidden = ready;
  $('modelFilters').hidden = list.length === 0;
  const roleOptions = [...roles.entries()].sort((a, b) => a[1].label.localeCompare(b[1].label, 'ru'));
  const roleButtons = [
    { key: '', label: 'Все роли', count: list.length },
    ...roleOptions.map(([key, role]) => ({ key, label: role.label, count: role.count }))
  ].map(role => {
    const button = element('button', {
      className: 'role-filter' + (selectedRole === role.key ? ' active' : ''),
      type: 'button',
      textContent: `${role.label} · ${role.count}`
    });
    button.dataset.role = role.key;
    return button;
  });
  $('roleFilters').replaceChildren(...roleButtons);
  $('modelGrid').replaceChildren(...filtered.map(model => modelCard(model, !ready)));
  $('modelStatus').textContent = !list.length
    ? ready
      ? 'Проверенные модели пока не добавлены.'
      : 'Пока нет моделей в вашей коллекции.'
    : !filtered.length
      ? 'По выбранным условиям ничего не найдено.'
      : query || selectedRole
        ? `Найдено моделей: ${filtered.length}`
        : `${ready ? 'Готовых / проверенных моделей' : 'Моих моделей'}: ${list.length}`;
  [...$('modelTabs').querySelectorAll('.model-tab')].forEach(button => {
    const selected = button.dataset.category === category;
    button.classList.toggle('active', selected);
    button.setAttribute('aria-pressed', String(selected));
    const count = button.dataset.category === 'ready' ? READY_MODELS.length : models.length;
    button.dataset.count = count ? String(count) : '';
  });
}

function startModelEdit(model) {
  editingModelId = model.id;
  $('modelTitle').value = model.title;
  $('modelRole').value = typeof model.role === 'string' ? model.role : '';
  $('modelDescription').value = typeof model.description === 'string' ? model.description : '';
  $('modelNsfw').checked = model.nsfw === true;
  $('modelUrl').value = model.url;
  $('modelImage').value = typeof model.image === 'string' ? model.image : '';
  $('modelSize').value = Number.isFinite(model.size) ? String(model.size) : '';
  $('modelAdd').open = true;
  $('modelAddLabel').textContent = 'Редактирование модели';
  $('saveModel').textContent = 'Сохранить изменения';
  $('cancelModelEdit').hidden = false;
  $('modelForm').scrollIntoView({ behavior: 'smooth', block: 'center' });
  $('modelTitle').focus({ preventScroll: true });
}

function resetModelEdit(close = false) {
  editingModelId = null;
  $('modelForm').reset();
  $('modelAddLabel').textContent = '＋ Добавить модель';
  $('saveModel').textContent = 'Добавить модель';
  $('cancelModelEdit').hidden = true;
  if (close) $('modelAdd').open = false;
}

$('cancelModelEdit').addEventListener('click', () => resetModelEdit(true));

$('modelTabs').addEventListener('click', event => {
  const button = event.target.closest('.model-tab');
  if (!button) return;
  category = button.dataset.category;
  selectedRole = '';
  $('modelSearch').value = '';
  render();
});

$('modelSearch').addEventListener('input', render);
$('roleFilters').addEventListener('click', event => {
  const button = event.target.closest('button[data-role]');
  if (!button) return;
  selectedRole = button.dataset.role;
  render();
});

$('exportModels').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(JSON.stringify(models, null, 2));
    showToast(`Экспортировано моделей: ${models.length}`);
  } catch {
    showToast('Не удалось скопировать JSON. Попробуйте скачать резервную копию');
  }
});

$('downloadModels').addEventListener('click', () => {
  const file = new Blob([JSON.stringify(models, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(file);
  const link = element('a', { href: url, download: `outfitter-models-${new Date().toISOString().slice(0, 10)}.json` });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(`Скачивается резервная копия: ${models.length} моделей`);
});

$('importModels').addEventListener('click', () => $('importFile').click());
$('importFile').addEventListener('change', async event => {
  const file = event.currentTarget.files[0];
  if (!file) return;
  event.currentTarget.value = '';

  try {
    const parsed = JSON.parse(await file.text());
    if (!Array.isArray(parsed)) throw new Error('Файл должен содержать массив моделей');

    const imported = parsed.map((item, index) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw new Error(`Запись ${index + 1} имеет неверный формат`);
      }
      const title = typeof item.title === 'string' ? item.title.trim() : '';
      const role = item.role === undefined || item.role === null
        ? ''
        : typeof item.role === 'string' ? item.role.trim() : null;
      const description = item.description === undefined || item.description === null
        ? ''
        : typeof item.description === 'string' ? item.description.trim() : null;
      const nsfw = item.nsfw === undefined ? false : item.nsfw;
      const url = typeof item.url === 'string' ? safeWebUrl(item.url) : '';
      const imageInput = typeof item.image === 'string' ? item.image.trim() : '';
      const image = imageInput ? safeWebUrl(imageInput) : '';
      const size = item.size === null || item.size === undefined ? null : Number(item.size);
      if (!title || title.length > 80 || !url) {
        throw new Error(`Проверьте название и ссылку у записи ${index + 1}`);
      }
      if (role === null || role.length > 60) throw new Error(`Проверьте роль у записи ${index + 1}`);
      if (description === null || description.length > 500) throw new Error(`Проверьте описание у записи ${index + 1}`);
      if (typeof nsfw !== 'boolean') throw new Error(`Проверьте отметку NSFW у записи ${index + 1}`);
      if (imageInput && !image) throw new Error(`Некорректная ссылка на превью в записи ${index + 1}`);
      if (size !== null && (!Number.isFinite(size) || size < 0)) {
        throw new Error(`Некорректный размер в записи ${index + 1}`);
      }
      return { title, role, description, nsfw, url, image, size };
    });

    const existingUrls = new Set(models.map(model => safeWebUrl(model.url)));
    const additions = imported
      .filter(model => !existingUrls.has(model.url))
      .map(model => ({
        ...model,
        id: `model-${Date.now()}-${Math.random().toString(36).slice(2)}`
      }));
    if (!additions.length) return showToast('Новых моделей для импорта нет');

    const combined = [...models, ...additions];
    if (!saveModels(combined)) return;
    models = combined;
    render();
    showToast(`Импортировано моделей: ${additions.length}`);
  } catch (error) {
    showToast(error instanceof Error ? `Импорт отменён: ${error.message}` : 'Не удалось прочитать JSON-файл');
  }
});

$('modelForm').addEventListener('submit', event => {
  event.preventDefault();
  const title = $('modelTitle').value.trim();
  const role = $('modelRole').value.trim();
  const description = $('modelDescription').value.trim();
  const nsfw = $('modelNsfw').checked;
  const url = safeWebUrl($('modelUrl').value.trim());
  const imageInput = $('modelImage').value.trim();
  const image = imageInput ? safeWebUrl(imageInput) : '';
  const sizeInput = $('modelSize').value.trim();
  const size = sizeInput ? Number(sizeInput) : null;

  if (!title || !url) return showToast('Укажите название и корректную ссылку на модель');
  if (role.length > 60 || description.length > 500) return showToast('Роль или описание слишком длинные');
  if (imageInput && !image) return showToast('Ссылка на превью должна начинаться с http:// или https://');
  if (sizeInput && (!Number.isFinite(size) || size < 0)) return showToast('Укажите корректный размер файла');

  const isEditing = editingModelId !== null;
  const previousModels = models;
  const model = { id: editingModelId || `model-${Date.now()}-${Math.random().toString(36).slice(2)}`, title, role, description, nsfw, url, image, size };
  models = isEditing
    ? models.map(item => item.id === editingModelId ? model : item)
    : [...models, model];
  if (!saveModels()) {
    models = previousModels;
    return;
  }
  resetModelEdit(isEditing);
  render();
  showToast(isEditing ? 'Изменения сохранены' : 'Модель добавлена');
});

render();
