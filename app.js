(() => {
  'use strict';
  const STORAGE_KEY = 'myTodoList.tasks.v1';
  const $ = (id) => document.getElementById(id);
  const form = $('taskForm');
  const titleInput = $('taskTitle');
  const descriptionInput = $('taskDescription');
  const deadlineInput = $('taskDeadline');
  const reminderInput = $('taskReminder');
  const priorityInput = $('taskPriority');
  const taskList = $('taskList');
  const emptyState = $('emptyState');
  const submitButton = $('submitButton');
  const cancelEdit = $('cancelEdit');
  let tasks = loadTasks();
  let editingId = null;
  let currentFilter = 'all';
  let toastTimer;
  const notifiedReminders = new Set();

  function loadTasks() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(saved) ? saved.filter(t => t && typeof t.id === 'string' && typeof t.title === 'string') : [];
    } catch { return []; }
  }
  function saveTasks() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks)); }
    catch { showToast('Úkol se nepodařilo uložit. Zkontroluj volné místo v telefonu.'); }
  }
  function showToast(message) {
    const toast = $('toast'); toast.textContent = message; toast.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
  }
  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  }
  function localDateKey(date) {
    return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
  }
  function formatDeadline(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('cs-CZ', {day:'numeric', month:'numeric', year:'numeric', hour:'2-digit', minute:'2-digit'}).format(date);
  }
  function deadlineStatus(task) {
    if (!task.deadline || task.completed) return '';
    const diff = new Date(task.deadline).getTime() - Date.now();
    if (diff < 0) return 'overdue';
    if (diff <= 24 * 60 * 60 * 1000) return 'due-soon';
    return '';
  }
  const priorityNames = {low:'Nízká', normal:'Normální', high:'Vysoká', urgent:'Urgentní'};
  function render() {
    const today = localDateKey(new Date());
    const doneToday = tasks.filter(t => t.completed && t.completedAt && localDateKey(new Date(t.completedAt)) === today).length;
    const open = tasks.filter(t => !t.completed).length;
    const todayTasks = tasks.filter(t => (t.createdAt && localDateKey(new Date(t.createdAt)) === today) || (t.completedAt && localDateKey(new Date(t.completedAt)) === today));
    const denominator = Math.max(todayTasks.length, doneToday);
    const percent = denominator ? Math.round(doneToday / denominator * 100) : 0;
    $('doneToday').textContent = doneToday;
    $('openCount').textContent = open;
    $('progressText').textContent = `${percent} %`;
    $('progressFill').style.width = `${percent}%`;
    $('totalCount').textContent = `${tasks.length} ${tasks.length === 1 ? 'úkol' : tasks.length >= 2 && tasks.length <= 4 ? 'úkoly' : 'úkolů'}`;
    const visible = tasks.filter(t => currentFilter === 'all' || (currentFilter === 'open' && !t.completed) || (currentFilter === 'done' && t.completed));
    taskList.innerHTML = visible.map(task => {
      const status = deadlineStatus(task);
      const priority = priorityNames[task.priority] ? task.priority : 'normal';
      const deadline = task.deadline ? `<div class="task-meta ${status ? 'warning' : ''}">${status === 'overdue' ? 'Po termínu · ' : status === 'due-soon' ? 'Blíží se termín · ' : 'Termín · '}${escapeHTML(formatDeadline(task.deadline))}</div>` : '';
      const reminder = task.reminder ? `<div class="task-meta">Připomenout · ${escapeHTML(formatDeadline(task.reminder))}</div>` : '';
      const detail = task.description ? `<p>${escapeHTML(task.description)}</p>` : '';
      return `<article class="task-card priority-${priority} ${task.completed ? 'completed' : ''} ${status}" data-id="${escapeHTML(task.id)}">
        <div class="task-main">
          <input class="task-check" type="checkbox" aria-label="Označit úkol jako ${task.completed ? 'aktivní' : 'hotový'}" ${task.completed ? 'checked' : ''} data-action="toggle">
          <div class="task-content"><div class="task-title">${escapeHTML(task.title)}</div><span class="priority-pill priority-${priority}">${priorityNames[priority]}</span>${deadline}${reminder}</div>
          <div class="task-actions"><button class="icon-button" type="button" aria-label="${task.expanded ? 'Skrýt' : 'Zobrazit'} podrobnosti" data-action="expand">${task.expanded ? '⌃' : '⌄'}</button></div>
        </div>
        ${task.expanded ? `<div class="task-details">${detail || '<p>Bez další poznámky.</p>'}<div class="task-details-actions"><button type="button" data-action="edit">Upravit</button><button type="button" data-action="delete">Smazat</button></div></div>` : ''}
      </article>`;
    }).join('');
    emptyState.classList.toggle('hidden', visible.length > 0);
    taskList.classList.toggle('hidden', visible.length === 0);
  }
  function resetForm() {
    form.reset(); priorityInput.value = 'normal'; editingId = null; $('formHeading').textContent = 'Přidat úkol';
    submitButton.textContent = '＋ Přidat úkol'; cancelEdit.classList.add('hidden');
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    const title = titleInput.value.trim();
    if (!title) { titleInput.focus(); return; }
    const description = descriptionInput.value.trim();
    const deadline = deadlineInput.value;
    const reminder = reminderInput.value;
    const priority = priorityInput.value;
    if (editingId) {
      const task = tasks.find(t => t.id === editingId);
      if (task) Object.assign(task, {title, description, deadline, reminder, priority, updatedAt: new Date().toISOString()});
      showToast('Úkol byl upraven.');
    } else {
      tasks.unshift({id: (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`), title, description, deadline, reminder, priority, completed:false, createdAt:new Date().toISOString(), completedAt:null, expanded:false});
      showToast('Úkol byl přidán.');
    }
    saveTasks(); resetForm(); render();
  });
  cancelEdit.addEventListener('click', resetForm);
  taskList.addEventListener('click', event => {
    const control = event.target.closest('[data-action]'); if (!control) return;
    const card = control.closest('[data-id]'); if (!card) return;
    const task = tasks.find(t => t.id === card.dataset.id); if (!task) return;
    const action = control.dataset.action;
    if (action === 'toggle') return;
    if (action === 'expand') task.expanded = !task.expanded;
    if (action === 'edit') {
      editingId = task.id; titleInput.value = task.title; descriptionInput.value = task.description || ''; deadlineInput.value = task.deadline || '';
      reminderInput.value = task.reminder || ''; priorityInput.value = task.priority || 'normal';
      $('formHeading').textContent = 'Upravit úkol'; submitButton.textContent = 'Uložit změny'; cancelEdit.classList.remove('hidden');
      window.scrollTo({top:0, behavior:'smooth'}); titleInput.focus();
    }
    if (action === 'delete') {
      if (!window.confirm(`Opravdu chceš smazat úkol „${task.title}“?`)) return;
      tasks = tasks.filter(t => t.id !== task.id); if (editingId === task.id) resetForm(); showToast('Úkol byl smazán.');
    }
    saveTasks(); render();
  });
  taskList.addEventListener('change', event => {
    if (!event.target.matches('[data-action="toggle"]')) return;
    const card = event.target.closest('[data-id]'); const task = tasks.find(t => t.id === card?.dataset.id); if (!task) return;
    task.completed = event.target.checked; task.completedAt = task.completed ? new Date().toISOString() : null;
    saveTasks(); render(); showToast(task.completed ? 'Skvělá práce! Úkol je hotový. ♡' : 'Úkol je znovu aktivní.');
  });
  document.querySelectorAll('.filter-button').forEach(button => button.addEventListener('click', () => {
    currentFilter = button.dataset.filter;
    document.querySelectorAll('.filter-button').forEach(b => b.classList.toggle('active', b === button)); render();
  }));
  $('enableNotifications').addEventListener('click', async () => {
    if (!('Notification' in window)) { showToast('Tento prohlížeč nepodporuje systémová upozornění. Připomenutí uvidíš při otevřené aplikaci.'); return; }
    try {
      const permission = await Notification.requestPermission();
      showToast(permission === 'granted' ? 'Upozornění jsou povolena. Připomenutí fungují při otevřené aplikaci.' : 'Upozornění nebyla povolena. Připomenutí se zobrazí v aplikaci.');
    } catch { showToast('Upozornění se nepodařilo povolit.'); }
  });
  function checkReminders() {
    const now = Date.now();
    tasks.forEach(task => {
      if (!task.completed && task.reminder && !notifiedReminders.has(task.id)) {
        const when = new Date(task.reminder).getTime();
        if (Number.isFinite(when) && when <= now) {
          notifiedReminders.add(task.id);
          const message = `Připomenutí: ${task.title}`;
          showToast(message);
          if ('Notification' in window && Notification.permission === 'granted') {
            try { new Notification('My Todo List', {body: task.title, tag: `todo-${task.id}`}); } catch {}
          }
        }
      }
    });
  }
  $('exportButton').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({app:'My Todo List',version:2,exportedAt:new Date().toISOString(),tasks}, null, 2)], {type:'application/json'});
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `moje-ukoly-${localDateKey(new Date())}.json`; a.click(); URL.revokeObjectURL(url);
    showToast('Záloha je připravená.');
  });
  $('importFile').addEventListener('change', async event => {
    const file = event.target.files?.[0]; if (!file) return;
    try {
      const data = JSON.parse(await file.text()); const imported = Array.isArray(data) ? data : data.tasks;
      if (!Array.isArray(imported) || !imported.every(t => t && typeof t.title === 'string')) throw new Error('invalid');
      if (!window.confirm(`Načíst ${imported.length} úkolů? Tato akce nahradí současný seznam.`)) return;
      tasks = imported.map(t => ({id:typeof t.id === 'string' ? t.id : `${Date.now()}-${Math.random()}`,title:t.title,description:typeof t.description === 'string' ? t.description : '',deadline:typeof t.deadline === 'string' ? t.deadline : '',reminder:typeof t.reminder === 'string' ? t.reminder : '',priority:['low','normal','high','urgent'].includes(t.priority) ? t.priority : 'normal',completed:!!t.completed,createdAt:t.createdAt || new Date().toISOString(),completedAt:t.completedAt || null,expanded:false}));
      saveTasks(); render(); showToast('Záloha byla obnovena.');
    } catch { showToast('Soubor se zálohou se nepodařilo načíst.'); }
    finally { event.target.value = ''; }
  });
  $('todayLabel').textContent = new Intl.DateTimeFormat('cs-CZ',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date());
  if ('serviceWorker' in navigator && location.protocol !== 'file:') window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
  render();
  checkReminders();
  setInterval(checkReminders, 30000);
})();
