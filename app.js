'use strict';

const STORAGE_KEY = 'annet-todo.tasks.v1';
const MAX_TITLE_LENGTH = 240;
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
const undoBar = document.querySelector('#undo-bar');
const undoButton = document.querySelector('#undo-button');
const filters = [...document.querySelectorAll('[data-filter]')];
let currentFilter = 'all';
let editing = null;
let lastDeleted = null;
let storageReadFailed = false;
let hasUnsavedChanges = false;

function showStorageNotice(message) {
  notice.textContent = message;
  notice.hidden = false;
}

function titleError(value) {
  if (!value.trim()) return 'Введите текст задачи.';
  if (value.length > MAX_TITLE_LENGTH) return `Не больше ${MAX_TITLE_LENGTH} символов.`;
  return '';
}

function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const saved = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(saved) || saved.some(task =>
      !task || typeof task.id !== 'string' || !task.id ||
      typeof task.title !== 'string' || titleError(task.title) ||
      typeof task.completed !== 'boolean'
    ) || new Set(saved.map(task => task.id)).size !== saved.length) {
      throw new Error('Invalid saved task list');
    }
    storageReadFailed = false;
    notice.hidden = true;
    return saved.map(({ id, title, completed }) => ({ id, title, completed }));
  } catch {
    storageReadFailed = true;
    showStorageNotice('Не удалось прочитать сохранённый список. Изменения останутся только на этой странице; сохранённые данные не будут перезаписаны.');
    return null;
  }
}

let tasks = loadTasks() || [];

function syncBeforeChange() {
  // Keep unsaved work in memory if a previous write failed.
  if (hasUnsavedChanges) return;
  const saved = loadTasks();
  if (saved !== null) tasks = saved;
}

function saveTasks() {
  hasUnsavedChanges = true;
  if (storageReadFailed) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    hasUnsavedChanges = false;
    notice.hidden = true;
  } catch {
    showStorageNotice('Браузер не разрешил сохранить изменения. Сейчас задачи доступны до закрытия или обновления страницы.');
  }
}

function announce(message) {
  status.textContent = message;
}

function focusTask(id, action, fallback = input) {
  const row = [...list.children].find(item => item.dataset.taskId === id);
  const target = row?.querySelector(`[data-action="${action}"]`);
  (target || fallback).focus();
}

function finishEditing() {
  const id = editing.id;
  editing = null;
  render();
  focusTask(id, 'edit');
}

function makeEditor(task) {
  const editor = document.createElement('form');
  editor.className = 'edit-form';
  editor.noValidate = true;
  editor.setAttribute('aria-label', 'Изменение задачи');
  const field = document.createElement('input');
  field.className = 'edit-input';
  field.type = 'text';
  field.maxLength = MAX_TITLE_LENGTH;
  field.value = editing.draft;
  field.dataset.action = 'editor';
  field.setAttribute('aria-label', 'Текст задачи');
  field.setAttribute('aria-describedby', 'edit-error');
  if (editing.error) field.setAttribute('aria-invalid', 'true');
  const error = document.createElement('p');
  error.id = 'edit-error';
  error.className = 'input-error';
  error.setAttribute('role', 'alert');
  error.textContent = editing.error;
  field.addEventListener('input', () => {
    editing.draft = field.value;
    editing.error = '';
    error.textContent = '';
    field.removeAttribute('aria-invalid');
  });
  field.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    finishEditing();
    announce('Изменения отменены.');
  });
  const controls = document.createElement('div');
  controls.className = 'edit-controls';
  const save = document.createElement('button');
  save.type = 'submit';
  save.textContent = 'Сохранить';
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.textContent = 'Отмена';
  cancel.addEventListener('click', () => {
    finishEditing();
    announce('Изменения отменены.');
  });
  controls.append(save, cancel);
  editor.append(field, error, controls);
  editor.addEventListener('submit', event => {
    event.preventDefault();
    const validation = titleError(field.value);
    if (validation) {
      editing.error = validation;
      error.textContent = validation;
      field.setAttribute('aria-invalid', 'true');
      field.focus();
      return;
    }
    syncBeforeChange();
    const current = tasks.find(candidate => candidate.id === task.id);
    if (!current) {
      finishEditing();
      announce('Эта задача уже удалена в другой вкладке.');
      return;
    }
    current.title = field.value.trim();
    saveTasks();
    finishEditing();
    announce('Задача изменена.');
  });
  return editor;
}

function makeTaskRow(task) {
  const item = document.createElement('li');
  item.className = `task-item${task.completed ? ' is-done' : ''}`;
  item.dataset.taskId = task.id;
  if (editing?.id === task.id) {
    item.append(makeEditor(task));
    return item;
  }

  const label = document.createElement('label');
  label.className = 'task-label';
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.className = 'task-checkbox';
  checkbox.dataset.action = 'checkbox';
  checkbox.checked = task.completed;
  checkbox.addEventListener('change', () => {
    const completed = checkbox.checked;
    syncBeforeChange();
    const current = tasks.find(candidate => candidate.id === task.id);
    if (current) {
      current.completed = completed;
      saveTasks();
    }
    render();
    focusTask(task.id, 'checkbox', filters.find(button => button.dataset.filter === currentFilter));
    announce(current ? completed ? 'Задача выполнена.' : 'Задача возвращена в работу.' : 'Эта задача уже удалена в другой вкладке.');
  });
  const title = document.createElement('span');
  title.className = 'task-title';
  title.textContent = task.title;
  label.append(checkbox, title);

  const actions = document.createElement('div');
  actions.className = 'task-actions';
  const edit = document.createElement('button');
  edit.type = 'button';
  edit.className = 'icon-button edit-button';
  edit.dataset.action = 'edit';
  edit.setAttribute('aria-label', `Изменить задачу «${task.title}»`);
  edit.title = 'Изменить задачу';
  edit.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15v5Z" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  edit.addEventListener('click', () => {
    editing = { id: task.id, draft: task.title, error: '' };
    render();
    focusTask(task.id, 'editor');
  });
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'icon-button delete-button';
  remove.dataset.action = 'remove';
  remove.setAttribute('aria-label', `Удалить задачу «${task.title}»`);
  remove.title = 'Удалить задачу';
  remove.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7M14 10v7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  remove.addEventListener('click', () => {
    const visibleIndex = [...list.children].indexOf(item);
    syncBeforeChange();
    const index = tasks.findIndex(candidate => candidate.id === task.id);
    if (index >= 0) {
      lastDeleted = { task: { ...tasks[index] }, index };
      tasks.splice(index, 1);
      saveTasks();
    }
    render();
    const next = list.children[Math.min(visibleIndex, list.children.length - 1)];
    (next?.querySelector('.delete-button') || input).focus();
    announce(index >= 0 ? 'Задача удалена. Можно отменить последнее удаление.' : 'Эта задача уже удалена в другой вкладке.');
  });
  actions.append(edit, remove);
  item.append(label, actions);
  return item;
}

function render() {
  if (editing && !tasks.some(task => task.id === editing.id)) editing = null;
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
  undoBar.hidden = lastDeleted === null;
  filters.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === currentFilter)));
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const validation = titleError(input.value);
  if (validation) {
    inputError.textContent = validation;
    input.setAttribute('aria-invalid', 'true');
    input.focus();
    return;
  }
  syncBeforeChange();
  const id = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  tasks.push({ id, title: input.value.trim(), completed: false });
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

undoButton.addEventListener('click', () => {
  if (!lastDeleted) return;
  syncBeforeChange();
  const { task, index } = lastDeleted;
  if (!tasks.some(candidate => candidate.id === task.id)) {
    tasks.splice(Math.min(index, tasks.length), 0, task);
    saveTasks();
  }
  lastDeleted = null;
  currentFilter = 'all';
  render();
  focusTask(task.id, 'checkbox');
  announce('Удаление отменено.');
});

window.addEventListener('storage', event => {
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  if (event.storageArea !== localStorage) return;
  if (hasUnsavedChanges) {
    showStorageNotice('Список изменён в другой вкладке. На этой странице есть несохранённые изменения; они сохранены в памяти до закрытия или обновления страницы.');
    return;
  }
  const active = document.activeElement;
  const row = active?.closest('.task-item');
  const selection = active?.dataset.action === 'editor' ? [active.selectionStart, active.selectionEnd] : null;
  const saved = loadTasks();
  if (saved === null) return;
  tasks = saved;
  render();
  if (row) {
    focusTask(row.dataset.taskId, active.dataset.action);
    if (selection && document.activeElement.dataset.action === 'editor') {
      document.activeElement.setSelectionRange(...selection);
    }
  }
  announce('Список обновлён в другой вкладке.');
});

render();
