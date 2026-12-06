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

let models = loadModels();
let toastTimer;
let category = 'mine';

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
  details.append(link);
  if (removable) {
    const remove = element('button', { className: 'chip', type: 'button', textContent: 'Удалить' });
    remove.addEventListener('click', () => {
      if (!confirm(`Удалить модель «${model.title}» из этого браузера?`)) return;
      models = models.filter(item => item.id !== model.id);
      if (saveModels()) render();
    });
    details.append(remove);
  }
  card.append(imageBox, details);
  return card;
}

function render() {
  const ready = category === 'ready';
  const list = ready ? READY_MODELS : models;
  $('myModels').hidden = ready;
  $('modelGrid').replaceChildren(...list.map(model => modelCard(model, !ready)));
  $('modelStatus').textContent = list.length
    ? `${ready ? 'Готовых / проверенных моделей' : 'Моих моделей'}: ${list.length}`
    : ready
      ? 'Проверенные модели пока не добавлены.'
      : 'У вас пока нет моделей. Добавьте первую с помощью формы ниже.';
  [...$('modelTabs').querySelectorAll('.model-tab')].forEach(button => {
    const selected = button.dataset.category === category;
    button.classList.toggle('active', selected);
    button.setAttribute('aria-pressed', String(selected));
    const count = button.dataset.category === 'ready' ? READY_MODELS.length : models.length;
    button.dataset.count = count ? String(count) : '';
  });
}

$('modelTabs').addEventListener('click', event => {
  const button = event.target.closest('.model-tab');
  if (!button) return;
  category = button.dataset.category;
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
      const url = typeof item.url === 'string' ? safeWebUrl(item.url) : '';
      const imageInput = typeof item.image === 'string' ? item.image.trim() : '';
      const image = imageInput ? safeWebUrl(imageInput) : '';
      const size = item.size === null || item.size === undefined ? null : Number(item.size);
      if (!title || title.length > 80 || !url) {
        throw new Error(`Проверьте название и ссылку у записи ${index + 1}`);
      }
      if (imageInput && !image) throw new Error(`Некорректная ссылка на превью в записи ${index + 1}`);
      if (size !== null && (!Number.isFinite(size) || size < 0)) {
        throw new Error(`Некорректный размер в записи ${index + 1}`);
      }
      return { title, url, image, size };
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
  const url = safeWebUrl($('modelUrl').value.trim());
  const imageInput = $('modelImage').value.trim();
  const image = imageInput ? safeWebUrl(imageInput) : '';
  const sizeInput = $('modelSize').value.trim();
  const size = sizeInput ? Number(sizeInput) : null;

  if (!title || !url) return showToast('Укажите название и корректную ссылку на модель');
  if (imageInput && !image) return showToast('Ссылка на превью должна начинаться с http:// или https://');
  if (sizeInput && (!Number.isFinite(size) || size < 0)) return showToast('Укажите корректный размер файла');

  models = [...models, { id: `model-${Date.now()}-${Math.random().toString(36).slice(2)}`, title, url, image, size }];
  if (!saveModels()) {
    models.pop();
    return;
  }
  event.currentTarget.reset();
  render();
  showToast('Модель добавлена');
});

render();
