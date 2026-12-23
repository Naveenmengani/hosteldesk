'use strict';
const $ = (id) => document.getElementById(id);
const esc = (x) =>
  String(x ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const icon = (name, size = 18) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.85" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
const money = (x) => '₹' + x.toLocaleString('en-IN');
const date = (iso, options = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  new Date(iso + 'T12:00:00Z').toLocaleDateString('en-IN', options);
const pages = {
  overview: ['Overview', 'layout-dashboard'],
  rooms: ['Rooms & beds', 'bed-double'],
  residents: ['Residents', 'users'],
  payments: ['Payments', 'wallet'],
  maintenance: ['Maintenance', 'wrench'],
  leave: ['Leave requests', 'calendar-clock'],
  activity: ['Activity log', 'history'],
};
const activeTickets = () => desk.tickets.filter((t) => t.status !== 'Resolved');
const pending = () => desk.leaves.filter((l) => l.status === 'Pending');
const rateText = (x) => money(x) + ' / month';
let page = 'overview',
  view = 'All',
  query = '',
  timer,
  saving = false,
  focusRoom = null;
const btn = (label, a, ico = '', style = 'primary', id = '') =>
  `<button class="${style}" data-action="${a}" data-id="${id}">${ico ? icon(ico, 16) : ''}${esc(label)}</button>`;
const ib = (label, a, ico, id = '') =>
  `<button aria-label="${esc(label)}" title="${esc(label)}" class="ib" data-action="${a}" data-id="${id}">${icon(ico, 19)}</button>`;
const link = (label, id) => `<a class="link" href="#${id}">${label} ${icon('arrow-right', 15)}</a>`;
function toast(message) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => ($('toast').hidden = true), 3400);
}
function avatar(name) {
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0])
    .join('')
    .toUpperCase();
  return `<span class="avatar a${name.charCodeAt(0) % 5}">${esc(initials)}</span>`;
}
function person(p, sub = '') {
  return `<button class="person" data-action="profile" data-id="${p.id}">${avatar(p.name)}<span>${esc(p.name)}${sub ? '<small>' + esc(sub) + '</small>' : ''}</span></button>`;
}
function badge(status) {
  const type = ['Paid', 'Approved', 'Available', 'Resolved', 'Active'].includes(status)
    ? 'green'
    : ['Due', 'High', 'Declined', 'Blocked'].includes(status)
      ? 'red'
      : ['Open', 'Pending', 'Partial'].includes(status)
        ? 'amber'
        : 'purple';
  return `<span class="tag ${type}">${esc(status)}</span>`;
}
function chrome() {
  const nav = Object.entries(pages)
    .map(([k, [label, ico]]) => {
      const n = k === 'maintenance' ? activeTickets().length : k === 'leave' ? pending().length : 0;
      return (
        (k === 'payments' ? '<div class="group">Operations</div>' : k === 'activity' ? '<hr>' : '') +
        `<a href="#${k}" ${page === k ? 'aria-current="page"' : ''}>${icon(ico, 19)}${label}${n ? '<b>' + n + '</b>' : ''}</a>`
      );
    })
    .join('');
  $('rail').innerHTML = `<a class="brand" href="#overview"><img src="logo.svg" alt="">HostelDesk</a>
   <div class="property">${icon('building-2', 19)}<span>Maple Residency<small>Hyderabad</small></span></div>
   <nav><div class="group">Workspace</div>${nav}</nav>
   <div class="foot">${server ? btn('Sign out', 'logout', 'log-out', 'plain') : `<div class="demo"><img src="residence.svg" alt=""><strong>Demo workspace</strong><small>Fictional data · saved locally</small>${btn('Reset demo', 'reset', 'refresh-cw', 'plain')}</div>`}
   ${btn('Help & shortcuts', 'help', 'circle-help', 'plain')}</div>`;
  $('bar').innerHTML = `${ib('Open navigation', 'menu', 'menu')}
   <button class="quick" data-action="find">${icon('search')}<span>Search residents, rooms…</span><kbd>/</kbd></button>
   <div class="right"><button class="ib bell" aria-label="Notifications" data-action="alerts">${icon('bell', 20)}${pending().length + activeTickets().length ? '<i></i>' : ''}</button>
   <button class="account" data-action="help"><span class="avatar">NM</span><span>Naveen M.<small>Hostel manager</small></span>${icon('chevron-down', 14)}</button></div>`;
}
function billing() {
  const now = monthNumber(desk.today);
  const people = desk.residents.filter((p) => !p.departed || monthNumber(p.departed) === now);
  // Payments apply to older months first. The ring counts only rent allocated to this month.
  const billed = total(people, (p) => p.rate);
  const received = total(people, (p) => Math.max(0, p.rate - due(p)));
  return { billed, received, pct: billed ? Math.round((100 * received) / billed) : 0 };
}
function stat(title, value, sub, ico, color, dest) {
  return `<a href="#${dest}" class="card stat"><div><span class="symbol ${color}">${icon(ico, 19)}</span>${title}</div><strong>${value}</strong><small>${sub}</small></a>`;
}
function roomStatus(r) {
  return r.blocked ? 'Blocked' : occupants(r.number).length === r.capacity ? 'Full' : 'Available';
}
function tile(r) {
  const status = roomStatus(r),
    people = occupants(r.number);
  const segments = Array.from(
    { length: r.capacity },
    (_, i) => `<i class="${people.some((p) => p.bed === i + 1) ? 'occupied' : ''}"></i>`,
  ).join('');
  const label =
    'Room ' + r.number + ' · ' + status + ' · ' + people.length + ' of ' + r.capacity + ' occupied';
  return `<button class="room ${status}" title="${label}" aria-label="${label}" data-action="room" data-id="${r.number}">
   <b>${r.number}</b><span>${r.blocked ? icon('wrench', 13) : segments}</span></button>`;
}
function roomMap(rooms) {
  const floors = [...new Set(rooms.map((r) => Math.floor(r.number / 100)))];
  if (!floors.length)
    return empty(
      'No rooms here',
      desk.rooms.length ? 'Try another filter.' : 'Create a room to start allocating beds.',
      btn('Add room', 'addRoom', 'plus'),
    );
  return floors
    .map(
      (f) =>
        `<div class="floor"><span>Floor ${f}</span><div>${rooms
          .filter((r) => Math.floor(r.number / 100) === f)
          .map(tile)
          .join('')}</div></div>`,
    )
    .join('');
}
const legend = () =>
  `<div class="legend">${['Full', 'Available', 'Blocked'].map((k) => `<span><i class="${k}"></i>${k}</span>`).join('')}</div>`;
function empty(title, desc = '', actions = '') {
  return `<div class="empty">${icon('clipboard-list', 25)}<strong>${title}</strong>${desc ? '<small>' + desc + '</small>' : ''}${actions}</div>`;
}
function panel(title, body, action = '', cls = '') {
  return `<section class="card panel ${cls}"><div class="head"><h2>${title}</h2>${action}</div>${body}</section>`;
}
function overview() {
  const people = current(),
    available = vacancies().length,
    beds = total(desk.rooms, (r) => r.capacity);
  const occupied = people.length,
    b = billing(),
    debt = total(people, due);
  const stats =
    stat(
      'Residents',
      occupied,
      people.filter(onLeave).length + ' on approved leave',
      'users',
      'purple',
      'residents',
    ) +
    stat(
      'Available beds',
      available,
      occupied + ' of ' + beds + ' beds occupied',
      'bed-double',
      'green',
      'rooms',
    ) +
    stat(
      'Rent collected',
      money(b.received),
      b.pct + '% of this month’s rent',
      'indian-rupee',
      'blue',
      'payments',
    ) +
    stat(
      'Outstanding',
      money(debt),
      people.filter((p) => due(p) > 0).length + ' residents with dues',
      'wallet',
      'amber',
      'payments',
    );
  const chart = `<div class="rent"><div class="ring" style="--progress:${b.pct}%"><div><strong>${b.pct}%</strong><small>Collected</small></div></div>
   <div class="rent-key"><div><span><i></i>Collected</span><b>${money(b.received)}</b></div><div><span><i></i>Pending</span><b>${money(b.billed - b.received)}</b></div></div></div>`;
  const repairs = activeTickets()
    .slice(0, 4)
    .map(
      (
        t,
      ) => `<button class="repair" data-action="repair" data-id="${t.id}"><span class="tool">${icon('wrench', 16)}</span>
   <span>${esc(t.title)}<small>Room ${t.room} · ${t.status}</small></span>${badge(t.priority)}</button>`,
    )
    .join('');
  return `<div class="stats">${stats}</div><div class="grid">
   ${panel('Room occupancy', roomMap(desk.rooms) + legend(), link('View rooms', 'rooms'), 'map')}
   ${panel('Rent overview', chart, '<small>' + date(desk.today, { month: 'short', year: 'numeric' }) + '</small>', 'donut')}
   ${panel('Recent payments', receipts(desk.payments.slice(0, 5), true), link('View all', 'payments'), 'recent')}
   ${panel('Maintenance', repairs || empty('No open repairs'), link('View all', 'maintenance'), 'repairs')}</div>`;
}
function table(headers, rows) {
  return rows.length
    ? `<div class="scroll"><table><thead><tr>${headers.map((x) => '<th>' + x + '</th>').join('')}</tr></thead><tbody>${rows.map((cols) => '<tr>' + cols.map((v) => '<td>' + v + '</td>').join('') + '</tr>').join('')}</tbody></table></div>`
    : empty('No matching records', 'New entries will appear here.');
}
function receipts(list, compact = false) {
  return table(
    ['Resident', 'Room', 'Amount', ...(compact ? [] : ['Method']), 'Paid on', ''],
    list.map((t) => [
      person(resident(t.resident)),
      t.room,
      '<b>' + money(t.amount) + '</b>',
      ...(compact ? [] : [esc(t.method)]),
      date(t.paid, compact ? { day: 'numeric', month: 'short' } : undefined),
      ib('Receipt ' + t.id, 'receipt', 'receipt-text', t.id),
    ]),
  );
}
const filters = {
  rooms: ['All', 'Available', 'Full', 'Blocked'],
  residents: ['All', 'Active', 'On leave', 'Checked out'],
  payments: ['Balances', 'Receipts'],
  maintenance: ['All', 'Open', 'In progress', 'Resolved'],
  leave: ['All', 'Pending', 'Approved', 'Declined', 'Cancelled'],
};
function matches(...args) {
  return args.join(' ').toLowerCase().includes(query.toLowerCase().trim());
}
function listView() {
  if (page === 'rooms') {
    const rooms = desk.rooms.filter(
      (r) => (view === 'All' || roomStatus(r) === view) && matches(r.number),
    );
    return '<div class="directory">' + roomMap(rooms) + legend() + '</div>';
  }
  if (page === 'residents') {
    const status = (p) => (p.departed ? 'Checked out' : onLeave(p) ? 'On leave' : 'Active');
    return table(
      ['Resident', 'Room & bed', 'Joined', 'Monthly rent', 'Status', ''],
      desk.residents
        .filter(
          (p) => (view === 'All' || view === status(p)) && matches(p.name, p.phone, slot(p), p.id),
        )
        .map((p) => [
          person(p, p.phone),
          slot(p),
          date(p.joined),
          money(p.rate),
          badge(status(p)),
          btn('Details', 'profile', '', 'secondary', p.id),
        ]),
    );
  }
  if (page === 'payments') {
    if (view === 'Receipts')
      return receipts(
        desk.payments.filter((t) => matches(resident(t.resident).name, t.room, t.method, t.id)),
      );
    return table(
      ['Resident', 'Bed', 'Monthly rent', 'Total due', 'Status', ''],
      current()
        .filter((p) => matches(p.name, p.room, p.phone))
        .sort((a, b) => due(b) - due(a))
        .map((p) => [
          person(p),
          slot(p),
          money(p.rate),
          '<b>' + money(due(p)) + '</b>',
          badge(!due(p) ? 'Paid' : due(p) < p.rate ? 'Partial' : 'Due'),
          due(p)
            ? btn('Record payment', 'pay', '', 'secondary', p.id)
            : ib('View resident', 'profile', 'chevron-right', p.id),
        ]),
    );
  }
  if (page === 'maintenance')
    return table(
      ['Request', 'Room', 'Reported', 'Priority', 'Status', ''],
      desk.tickets
        .filter((t) => (view === 'All' || view === t.status) && matches(t.title, t.room, t.id))
        .map((t) => [
          '<b class="wrap">' + esc(t.title) + '</b><small>#' + t.id + '</small>',
          t.room,
          date(t.created),
          badge(t.priority),
          badge(t.status),
          btn('Details', 'repair', '', 'secondary', t.id),
        ]),
    );
  if (page === 'leave')
    return table(
      ['Resident', 'From', 'Through', 'Reason', 'Status', ''],
      desk.leaves
        .filter(
          (l) => (view === 'All' || view === l.status) && matches(resident(l.resident).name, l.reason),
        )
        .map((l) => [
          person(resident(l.resident)),
          date(l.start),
          date(l.end),
          '<span class="wrap">' + esc(l.reason) + '</span>',
          badge(l.status),
          l.status === 'Pending' ? btn('Review', 'review', '', 'secondary', l.id) : '—',
        ]),
    );
  return table(
    ['Activity', 'Date', 'Reference'],
    desk.events
      .filter((e) => matches(e.note, e.id))
      .map((e) => ['<span class="wrap">' + esc(e.note) + '</span>', date(e.created), '#' + e.id]),
  );
}
const actions = {
  overview: ['New check-in', 'admit'],
  rooms: ['Add room', 'addRoom'],
  residents: ['New check-in', 'admit'],
  payments: ['Record payment', 'pay'],
  maintenance: ['New request', 'ticket'],
  leave: ['Request leave', 'leave'],
};
function render() {
  chrome();
  const subtitle = {
    overview: date(desk.today, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    rooms: 'Select a room to see bed assignments or change availability.',
    residents: 'Manage check-ins, bed transfers and departures.',
    payments: 'Balances include previous months. Payments cover the oldest rent first.',
    maintenance: 'Track repairs from the first report through resolution.',
    leave: 'Approved leave keeps the resident’s bed assigned.',
    activity: 'The most recent 200 changes to this workspace.',
  };
  const act = actions[page];
  const title = `<div class="title"><div><h1>${pages[page][0]}</h1><p>${subtitle[page]}</p></div><div class="actions">
 ${page === 'overview' ? btn('Record payment', 'pay', 'wallet', 'secondary') : ['payments', 'residents'].includes(page) ? btn('Export CSV', 'export', 'download', 'secondary') : ''}
 ${act ? btn(act[0], act[1], 'plus') : ''}</div></div>`;
  const tabs = (filters[page] || [])
    .map(
      (v) =>
        `<button class="tab" aria-pressed="${v === view}" data-action="filter" data-id="${v}">${v}</button>`,
    )
    .join('');
  $('content').innerHTML =
    title +
    (page === 'overview'
      ? overview()
      : `<section class="card listing">
 <div class="filters"><div>${tabs}</div><label class="mini">${icon('search', 16)}<input id="query" aria-label="Filter records" placeholder="Filter records" value="${esc(query)}"></label></div>
 <div id="rows">${listView()}</div></section>`);
  document.title = pages[page][0] + ' · HostelDesk';
}
function route() {
  page = Object.hasOwn(pages, location.hash.slice(1)) ? location.hash.slice(1) : 'overview';
  view = filters[page]?.[0] || 'All';
  query = '';
  $('modal').close();
  document.body.classList.remove('show');
  render();
  scrollTo(0, 0);
}

function popup(title, body) {
  const modal = $('modal');
  modal.innerHTML = `<div class="head"><h2>${esc(title)}</h2>${ib('Close', 'close', 'x')}</div>${body}`;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
  modal.querySelector('input:not([type=hidden]),select')?.focus();
}
const field = (label, name, attrs = '') =>
  `<label>${label}<input name="${name}" ${attrs} required></label>`;
const select = (label, name, values, selected) =>
  `<label>${label}<select name="${name}" required>${values.map(([v, l]) => `<option value="${esc(v)}" ${String(selected) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
const details = (rows) =>
  '<dl>' +
  rows.map(([k, v]) => '<div><dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd></div>').join('') +
  '</dl>';
function form(title, action, fields, label, id = 0) {
  popup(
    title,
    `<form data-op="${action}" data-ref="${id}" data-revision="${desk.version}">${fields}
 <div class="error" role="alert"></div><div class="actions">${btn('Cancel', 'close', '', 'secondary').replace('<button', '<button type="button"')}
 <button class="primary" type="submit">${esc(label)}</button></div></form>`,
  );
}
function bedSelect(target) {
  return select(
    'Room & bed',
    'slot',
    vacancies().map((v) => [v.room + '-' + v.bed, slot(v)]),
    target,
  );
}
const personSelect = (people, id) =>
  select(
    'Resident',
    'id',
    people.map((p) => [p.id, p.name + ' · ' + slot(p)]),
    id,
  );
const noBeds = () =>
  popup(
    'No beds available',
    empty(
      'Add a room or free up a bed',
      'Only open rooms with empty beds can accept a check-in.',
      btn('Add room', 'addRoom', 'plus'),
    ),
  );
function roomDetail(id) {
  const r = roomBy(id),
    members = occupants(id);
  const list = Array.from({ length: r.capacity }, (_, i) => {
    const p = members.find((p) => p.bed === i + 1);
    return `<div class="line"><b>Bed ${String.fromCharCode(65 + i)}</b>${p ? person(p) : r.blocked ? badge('Blocked') : btn('Check in', 'admit', 'plus', 'secondary', r.number + '-' + (i + 1))}</div>`;
  }).join('');
  popup(
    'Room ' + r.number,
    `<p>Floor ${Math.floor(r.number / 100)} · ${members.length} of ${r.capacity} occupied</p>${list}<div class="actions">${btn('Report repair', 'ticket', 'wrench', 'secondary', id)}
 ${members.length ? '' : btn(r.blocked ? 'Reopen room' : 'Block room', 'block', '', 'secondary', id)}</div>`,
  );
}
function profile(id) {
  const p = resident(id);
  const history = desk.payments
    .filter((t) => t.resident === p.id)
    .map(
      (t) =>
        `<button class="line" data-action="receipt" data-id="${t.id}">${date(t.paid)} · ${esc(t.method)}<b>${money(t.amount)} ›</b></button>`,
    )
    .join('');
  popup(
    p.name,
    details([
      ['Resident ID', '#' + id],
      ['Phone', p.phone],
      ['Room & bed', slot(p)],
      ['Joined', date(p.joined)],
      ['Monthly rent', money(p.rate)],
      ['Balance', money(due(p))],
      ['Status', p.departed ? 'Checked out ' + date(p.departed) : onLeave(p) ? 'On leave' : 'Active'],
    ]) +
      (p.departed
        ? ''
        : '<div class="actions">' +
          (due(p)
            ? btn('Record payment', 'pay', 'wallet', 'primary', id)
            : btn('Check out', 'checkout', 'door-open', 'secondary', id)) +
          btn('Move bed', 'move', 'arrow-right-left', 'secondary', id) +
          btn('Leave', 'leave', 'calendar-days', 'secondary', id) +
          '</div>') +
      '<h3>Receipts</h3>' +
      (history || '<p>No payments recorded.</p>'),
  );
}
function receipt(id) {
  const t = desk.payments.find((t) => t.id === +id);
  popup(
    'Rent receipt #' + t.id,
    `<div class="receipt"><b>Maple Residency · Hyderabad</b><small>${server ? 'Payment record' : 'Sample receipt · demo only'}</small>
 <strong>${money(t.amount)}</strong>${details([
   ['Resident', resident(t.resident).name],
   ['Room at payment', t.room],
   ['Date', date(t.paid)],
   ['Method', t.method],
 ])}</div>
 <div class="actions">${btn('Print receipt', 'print', 'printer')}</div>`,
  );
}
function fillAmount() {
  const f = $('modal').querySelector('form'),
    p = resident(f.elements.id.value);
  f.elements.amount.max = f.elements.amount.value = due(p);
  $('balance').textContent = 'Outstanding balance · ' + money(due(p));
}
function findResults(s) {
  const q = s.trim().toLowerCase();
  $('hits').innerHTML =
    current()
      .filter((p) => (p.name + ' ' + p.phone + ' ' + slot(p)).toLowerCase().includes(q))
      .slice(0, 6)
      .map((p) => person(p, slot(p)))
      .join('') +
    desk.rooms
      .filter((r) => String(r.number).includes(q))
      .slice(0, 4)
      .map((r) =>
        btn('Room ' + r.number + ' · ' + roomStatus(r), 'room', 'bed-double', 'plain', r.number),
      )
      .join('');
  if (!$('hits').children.length)
    $('hits').innerHTML = '<p>No matching rooms or current residents.</p>';
}
function exported() {
  const rows = [...document.querySelectorAll('#rows table tr')].map((tr) =>
    [...tr.children]
      .slice(0, -1)
      .map((td) => {
        const v = td.innerText.trim().replace(/\s+/g, ' ').replace(/"/g, '""');
        return '"' + (/^[=+@-]/.test(v) ? "'" : '') + v + '"';
      })
      .join(','),
  );
  if (rows.length < 2) return toast('No matching records to export.');
  const url = URL.createObjectURL(
    new Blob(['\ufeff' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = 'hosteldesk-' + page + '-' + view + '-' + desk.today + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function action(kind, id) {
  const m = $('modal');
  switch (kind) {
    case 'close':
      m.close();
      break;
    case 'menu':
      document.body.classList.toggle('show');
      break;
    case 'filter':
      view = id;
      render();
      break;
    case 'print':
      window.print();
      break;
    case 'export':
      exported();
      break;
    case 'receipt':
      receipt(id);
      break;
    case 'profile':
      profile(id);
      break;
    case 'room':
      roomDetail(id);
      break;
    case 'addRoom':
      form(
        'Add room',
        'addRoom',
        field('Room number', 'room', 'type="number" min="101" max="999" placeholder="401"') +
          field('Number of beds', 'capacity', 'type="number" min="1" max="6" value="3"') +
          '<p>The first digit sets the floor. Use 01–99 for the room.</p>',
        'Add room',
      );
      break;
    case 'block': {
      const r = roomBy(id);
      form(
        r.blocked ? 'Reopen room' : 'Block room',
        'block',
        `<input type="hidden" name="room" value="${r.number}"><p>Room ${r.number} will ${r.blocked ? 'accept check-ins again' : 'be unavailable for check-ins'}.</p>`,
        'Confirm',
      );
      break;
    }
    case 'admit':
      if (!vacancies().length) return noBeds();
      form(
        'New check-in',
        'admit',
        (!server
          ? '<p class="hint">Use fictional details only. Changes stay in this browser.</p>'
          : '') +
          field('Full name', 'name', 'maxlength="80" autocomplete="off"') +
          field(
            'Phone number',
            'phone',
            'type="tel" inputmode="numeric" pattern="[0-9]{10}" maxlength="10" placeholder="10 digits" autocomplete="off"',
          ) +
          '<div class="pair">' +
          bedSelect(id) +
          field('Monthly rent (₹)', 'rate', 'type="number" min="1" max="100000" value="6500"') +
          '</div>' +
          '<p>Check-in today, ' +
          date(desk.today) +
          '. Full rent applies for each calendar month, including this one.</p>',
        'Check in',
      );
      break;
    case 'move':
      if (!vacancies().length) return noBeds();
      form(
        'Move bed',
        'move',
        '<p>' +
          esc(resident(id).name) +
          ' · currently ' +
          slot(resident(id)) +
          '</p>' +
          bedSelect() +
          '<p>Monthly rent stays the same.</p>',
        'Confirm move',
        id,
      );
      break;
    case 'checkout':
      form(
        'Confirm checkout',
        'checkout',
        '<p>Release bed ' +
          slot(resident(id)) +
          ' for ' +
          esc(resident(id).name) +
          ' and close current or upcoming leave. Receipts remain available.</p>',
        'Check out',
        id,
      );
      break;
    case 'pay': {
      const people = current().filter((p) => due(p) > 0);
      if (!people.length)
        return popup(
          'Record payment',
          empty('No rent outstanding', 'New charges appear on check-in and each new month.'),
        );
      form(
        'Record payment',
        'pay',
        personSelect(people, id) +
          '<b class="hint" id="balance"></b>' +
          field('Amount (₹)', 'amount', 'type="number" min="1" step="1"') +
          select(
            'Payment method',
            'method',
            ['UPI', 'Cash', 'Bank transfer'].map((x) => [x, x]),
          ) +
          '<p>This records money already received. No funds are transferred.</p>',
        'Save payment',
      );
      fillAmount();
      break;
    }
    case 'ticket':
      if (!desk.rooms.length) return noBeds();
      form(
        'New maintenance request',
        'ticket',
        select(
          'Room',
          'room',
          desk.rooms.map((r) => [r.number, 'Room ' + r.number]),
          id,
        ) +
          field('Issue', 'title', 'maxlength="140" placeholder="Describe the repair"') +
          select(
            'Priority',
            'priority',
            ['Normal', 'High', 'Low'].map((x) => [x, x]),
          ),
        'Create request',
      );
      break;
    case 'repair': {
      const t = desk.tickets.find((t) => t.id === +id);
      const info =
        '<p>' +
        esc(t.title) +
        '</p>' +
        details([
          ['Room', t.room],
          ['Priority', t.priority],
          ['Reported', date(t.created)],
          ['Status', t.status],
        ]);
      if (t.status === 'Resolved') popup('Request #' + id, info);
      else
        form(
          'Request #' + id,
          'advance',
          info,
          t.status === 'Open' ? 'Start repair' : 'Mark resolved',
          id,
        );
      break;
    }
    case 'leave':
      if (!current().length) return popup('Leave request', empty('No active residents'));
      form(
        'Request leave',
        'leave',
        personSelect(current(), id) +
          '<div class="pair">' +
          field('From', 'start', `type="date" min="${desk.today}" value="${desk.today}"`) +
          field('Through', 'end', `type="date" min="${desk.today}" value="${desk.today}"`) +
          '</div>' +
          field('Reason', 'reason', 'maxlength="120"'),
        'Submit request',
      );
      break;
    case 'review': {
      const l = desk.leaves.find((l) => l.id === +id);
      form(
        'Review leave',
        'decide',
        details([
          ['Resident', resident(l.resident).name],
          ['From', date(l.start)],
          ['Through', date(l.end)],
          ['Reason', l.reason],
        ]) +
          select('Decision', 'status', [
            ['Approved', 'Approve'],
            ['Declined', 'Decline'],
          ]),
        'Save decision',
        id,
      );
      break;
    }
    case 'find':
      popup(
        'Quick search',
        '<input id="find" aria-label="Search" placeholder="Name, phone, room or bed"><div id="hits"></div>',
      );
      findResults('');
      break;
    case 'alerts':
      popup(
        'Notifications',
        '<h3>Pending leave</h3>' +
          (pending()
            .map((l) =>
              btn(
                resident(l.resident).name + ' · ' + date(l.start),
                'review',
                'calendar-days',
                'plain',
                l.id,
              ),
            )
            .join('') || '<p>All reviewed</p>') +
          '<h3>Open repairs</h3>' +
          (activeTickets()
            .map((t) => btn(t.room + ' · ' + t.title, 'repair', 'wrench', 'plain', t.id))
            .join('') || '<p>All resolved</p>'),
      );
      break;
    case 'reset':
      form(
        'Restore sample data',
        'reset',
        '<p>This replaces your changes in this browser with the original fictional residents and payments.</p>',
        'Restore demo',
      );
      break;
    case 'help':
      popup(
        'HostelDesk',
        `<p>Maple Residency · Hostel manager</p><h3>Getting started</h3><p>Choose a room to view its beds. Check in a resident, record rent and print a receipt. Clear the full balance before checkout.</p>
     <h3>Billing</h3><p>Every occupied calendar month is billed in full. Payments first reduce previous dues. Outstanding includes all months.</p>
     <h3>Shortcuts</h3><p>Press / to search or Esc to close a dialog.</p><h3>Storage</h3><p>${server ? 'Signed in to the Java server.' : 'Fictional workspace for practice. Data stays in this browser. Please use sample details only.'}</p>
     <div class="actions">${server ? btn('Sign out', 'logout', 'log-out', 'secondary') : btn('Reset demo', 'reset', 'refresh-cw', 'secondary')}</div>`,
      );
      break;
    case 'logout': {
      const f = document.createElement('form');
      f.action = '/logout';
      f.method = 'POST';
      f.innerHTML = '<input type="hidden" name="_csrf" value="' + esc(csrf) + '">';
      document.body.append(f);
      f.submit();
      break;
    }
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action]');
  if (b && !saving) action(b.dataset.action, b.dataset.id);
  if (e.target.closest('a[href^="#"]') || e.target.id === 'veil')
    document.body.classList.remove('show');
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'query') {
    query = e.target.value;
    $('rows').innerHTML = listView();
  }
  if (e.target.id === 'find') findResults(e.target.value);
  if (e.target.name === 'id' && e.target.form?.dataset.op === 'pay') fillAmount();
  if (e.target.name === 'start') {
    const end = e.target.form.elements.end;
    end.min = e.target.value;
    if (end.value < end.min) end.value = end.min;
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !$('modal').open && e.target.tagName !== 'INPUT') {
    e.preventDefault();
    action('find');
  }
  if (e.key === 'Escape') document.body.classList.remove('show');
});
$('modal').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (saving) return;
  const f = e.target,
    op = f.dataset.op;
  const c = { action: op, id: +f.dataset.ref };
  for (const [k, v] of new FormData(f)) {
    if (k === 'slot') {
      [c.room, c.bed] = v.split('-').map(Number);
    } else c[k] = ['room', 'capacity', 'id', 'amount', 'rate'].includes(k) ? Number(v) : v.trim();
  }
  saving = true;
  f.querySelector('[type=submit]').disabled = true;
  try {
    if (op === 'reset' && !server) {
      const fresh = sample();
      localStorage.setItem(key, JSON.stringify(fresh));
      desk = fresh;
    } else {
      if (+f.dataset.revision !== desk.version) throw Error('Please reopen this form.');
      await commit(c);
    }
    $('modal').close();
    query = '';
    view = filters[page]?.[0] || 'All';
    render();
    toast(op === 'reset' ? 'Sample data restored' : desk.events[0].note);
    if (op === 'pay') receipt(desk.payments[0].id);
  } catch (err) {
    f.querySelector('.error').textContent = err.message;
    render();
  } finally {
    saving = false;
    f.querySelector('[type=submit]').disabled = false;
  }
});
window.addEventListener('hashchange', () => {
  if (desk) route();
});
async function refresh() {
  try {
    await loadDesk();
    if (desk) route();
  } catch {
    $('content').textContent =
      'Unable to open HostelDesk. Check your connection and allow browser storage, then reload.';
  }
}
window.addEventListener('storage', (e) => {
  if (!server && e.key === key) refresh();
});
window.addEventListener('focus', () => {
  if (desk && !saving && !$('modal').open && (server || todayIST() !== desk.today))
    loadDesk()
      .then(render)
      .catch(() => toast('Refresh failed. Reload to retry.'));
});
refresh();
