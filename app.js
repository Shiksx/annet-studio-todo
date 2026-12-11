'use strict';

const STORAGE_KEY = 'annet-todo.tasks.v1';
const form = document.querySelector('#task-form');
const input = document.querySelector('#task-input');
const inputError = document.querySelector('#input-error');
const list = document.querySelector('#task-list');
const count = document.querySelector('#task-count');
const empty = document.querySelector('#empty-state');
const emptyTitle = document.querySelector('#empty-title');
const emptyDescription = document.querySelector('#empty-description');
const notice = document.querySelector('#storage-notice');
const status = document.querySelector('#action-status');
const filters = [...document.querySelectorAll('[data-filter]')];
let currentFilter = 'all';

function showStorageNotice(message) {
  notice.textContent = message;
  notice.hidden = false;
}

function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return [];
    const saved = JSON.parse(raw);
    if (!Array.isArray(saved) || saved.some(task =>
      !task || typeof task.id !== 'string' || !task.id ||
      typeof task.title !== 'string' || !task.title.trim() ||
      typeof task.completed !== 'boolean'
    ) || new Set(saved.map(task => task.id)).size !== saved.length) {
      throw new Error('Invalid saved task list');
    }
    return saved.map(({ id, title, completed }) => ({ id, title, completed }));
  } catch {
    showStorageNotice('Не удалось прочитать сохранённый список. Можно начать новый; проверьте доступность хранилища браузера.');
    return [];
  }
}

let tasks = loadTasks();

function saveTasks() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    notice.hidden = true;
  } catch {
    showStorageNotice('Браузер не разрешил сохранить изменения. Сейчас задачи доступны до закрытия или обновления страницы.');
  }
}

function announce(message) {
  status.textContent = message;
}

function makeTaskRow(task) {
  const item = document.createElement('li');
  item.className = `task-item${task.completed ? ' is-done' : ''}`;
  item.dataset.taskId = task.id;

  const label = document.createElement('label');
  label.className = 'task-label';
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.className = 'task-checkbox';
  checkbox.checked = task.completed;
  checkbox.addEventListener('change', () => {
    task.completed = checkbox.checked;
    saveTasks();
    render();
    // Restore focus after replacing the list so keyboard use remains predictable.
    const replacement = [...list.querySelectorAll('.task-item')]
      .find(row => row.dataset.taskId === task.id)?.querySelector('input');
    (replacement || filters.find(button => button.dataset.filter === currentFilter)).focus();
    announce(task.completed ? 'Задача выполнена.' : 'Задача возвращена в работу.');
  });
  const title = document.createElement('span');
  title.className = 'task-title';
  title.textContent = task.title;
  label.append(checkbox, title);

  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'delete-button';
  remove.setAttribute('aria-label', `Удалить задачу «${task.title}»`);
  remove.title = 'Удалить задачу';
  remove.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7M14 10v7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  remove.addEventListener('click', () => {
    const visibleRows = [...list.children];
    const index = visibleRows.indexOf(item);
    tasks = tasks.filter(candidate => candidate.id !== task.id);
    saveTasks();
    render();
    const next = list.children[Math.min(index, list.children.length - 1)];
    (next?.querySelector('.delete-button') || input).focus();
    announce('Задача удалена.');
  });
  item.append(label, remove);
  return item;
}

function render() {
  const visible = tasks.filter(task => currentFilter === 'all' ||
    (currentFilter === 'done' ? task.completed : !task.completed));
  list.replaceChildren(...visible.map(makeTaskRow));
  const completed = tasks.filter(task => task.completed).length;
  count.textContent = `Готово: ${completed} из ${tasks.length}`;
  empty.hidden = visible.length > 0;
  const firstTask = tasks.length === 0;
  emptyTitle.textContent = firstTask ? 'Здесь появятся ваши задачи' :
    currentFilter === 'done' ? 'Пока нет выполненных задач' : 'Все задачи выполнены';
  emptyDescription.textContent = firstTask ? 'Добавьте первую задачу выше.' :
    currentFilter === 'done' ? 'Отметьте задачу, когда закончите её.' : 'Можно отдохнуть или добавить новую задачу.';
  filters.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === currentFilter)));
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const title = input.value.trim();
  if (!title) {
    inputError.textContent = 'Введите текст задачи.';
    input.setAttribute('aria-invalid', 'true');
    input.focus();
    return;
  }
  const id = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  tasks.push({ id, title, completed: false });
  currentFilter = currentFilter === 'done' ? 'all' : currentFilter;
  saveTasks();
  render();
  form.reset();
  inputError.textContent = '';
  input.removeAttribute('aria-invalid');
  input.focus();
  announce('Задача добавлена.');
});

input.addEventListener('input', () => {
  inputError.textContent = '';
  input.removeAttribute('aria-invalid');
});

filters.forEach(button => button.addEventListener('click', () => {
  currentFilter = button.dataset.filter;
  render();
}));

render();
