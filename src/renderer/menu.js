/* Menu klik kanan dan dialog isian nama */
let menuReturn = null; // elemen yang difokus sebelum menu dibuka; fokus kembali ke sana saat menu ditutup
function closeMenu() {
  const menu = $('#menu'); if (menu.hidden) return;
  const hadFocus = menu.contains(document.activeElement);
  menu.hidden = true;
  if (hadFocus && menuReturn?.isConnected) menuReturn.focus({ preventScroll: true });
  menuReturn = null;
}

/* items: [label, aksi] | '-' (garis) | { head: 'judul' } */
function openMenu(x, y, items) {
  const menu = $('#menu');
  if (menu.hidden) menuReturn = document.activeElement;
  menu.replaceChildren(...items.map(item => {
    if (item === '-') return document.createElement('hr');
    if (item.head) { const d = document.createElement('div'); d.className = 'menuhead'; d.textContent = item.head; return d; }
    const b = document.createElement('button'); b.setAttribute('role', 'menuitem'); b.textContent = item[0];
    b.onclick = () => { closeMenu(); item[1](); };
    return b;
  }));
  menu.hidden = false;
  const { width, height } = menu.getBoundingClientRect();
  menu.style.left = Math.max(8, Math.min(x, innerWidth - width - 8)) + 'px';
  menu.style.top = Math.max(8, Math.min(y, innerHeight - height - 8)) + 'px';
  menu.querySelector('button')?.focus();
}
document.addEventListener('pointerdown', e => { if (!$('#menu').contains(e.target)) closeMenu(); });
window.addEventListener('blur', closeMenu);
window.addEventListener('resize', closeMenu);
$('#menu').addEventListener('keydown', e => {
  const items = [...$('#menu').querySelectorAll('button')], i = items.indexOf(document.activeElement);
  if (e.key === 'Escape') closeMenu();
  else if (e.key === 'ArrowDown') items[(i + 1) % items.length].focus();
  else if (e.key === 'ArrowUp') items[(i - 1 + items.length) % items.length].focus();
  else return;
  e.preventDefault(); e.stopPropagation();
});

/* pengganti window.prompt (tidak didukung Electron) */
function askName(title, initial = '') {
  const dlg = $('#ask'), input = $('#askInput');
  $('#askTitle').textContent = title; input.value = initial;
  dlg.returnValue = '';
  dlg.showModal(); input.select();
  return new Promise(resolve => dlg.addEventListener('close', () => resolve(dlg.returnValue === 'ok' ? input.value.trim() : ''), { once: true }));
}
$('#askCancel').onclick = () => $('#ask').close();

/* urutkan dengan drag (atau Alt+↑/↓). `group` memisahkan daftar yang berbeda */
let dragging = null;
function sortable(el, group, index, move) {
  el.draggable = true;
  el.addEventListener('dragstart', e => { dragging = { group, index }; e.dataTransfer.effectAllowed = 'move'; el.classList.add('dragging'); });
  el.addEventListener('dragend', () => { dragging = null; el.classList.remove('dragging'); });
  el.addEventListener('dragover', e => { if (dragging?.group !== group) return; e.preventDefault(); el.classList.add('dropat'); });
  el.addEventListener('dragleave', () => el.classList.remove('dropat'));
  el.addEventListener('drop', e => {
    el.classList.remove('dropat');
    if (dragging?.group !== group) return;
    e.preventDefault();
    if (dragging.index !== index) move(dragging.index, index);
  });
  el.addEventListener('keydown', e => {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault(); e.stopPropagation();
    const parent = el.parentElement, to = index + (e.key === 'ArrowUp' ? -1 : 1);
    move(index, to);
    parent.querySelectorAll('[draggable=true]')[to]?.focus();
  });
}
function moveItem(arr, from, to) {
  if (to < 0 || to >= arr.length) return false;
  arr.splice(to, 0, arr.splice(from, 1)[0]);
  return true;
}
