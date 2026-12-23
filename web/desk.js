'use strict';
const server = window.HOSTEL_SERVER;
const key = 'hosteldesk:sample:v1';
let desk, csrf;
const todayIST = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date());
function offset(date, days) {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
const monthNumber = (date) => +date.slice(0, 4) * 12 + +date.slice(5, 7);
const total = (list, value) => list.reduce((a, b) => a + value(b), 0);
const current = () => desk.residents.filter((p) => !p.departed);
const resident = (id) => desk.residents.find((p) => p.id === +id);
const roomBy = (no) => desk.rooms.find((r) => r.number === +no);
const occupants = (no) => current().filter((p) => p.room === +no);
const slot = (p) => p.room + '-' + String.fromCharCode(64 + p.bed);
const rentPaid = (p) =>
  total(
    desk.payments.filter((t) => t.resident === p.id),
    (t) => t.amount,
  );
function due(p) {
  return (1 + monthNumber(p.departed || desk.today) - monthNumber(p.joined)) * p.rate - rentPaid(p);
}
function vacancies() {
  return desk.rooms
    .filter((r) => !r.blocked)
    .flatMap((r) => Array.from({ length: r.capacity }, (_, i) => ({ room: r.number, bed: i + 1 })))
    .filter((b) => !occupants(b.room).some((p) => p.bed === b.bed));
}
const onLeave = (p) =>
  desk.leaves.some(
    (l) =>
      l.resident === p.id && l.status === 'Approved' && l.start <= desk.today && desk.today <= l.end,
  );
function sample() {
  const today = todayIST(),
    day = (n) => offset(today, n);
  const names =
    'Ananya Reddy|Arjun Rao|Kavya Nair|Rohan Das|Nikhil Kumar|Meera Shah|Aditya Verma|Diya Patel|Kiran Raj|Tara Singh|Sai Kiran|Ishita Roy|Akhil Jain|Riya Sharma|Anil Joshi|Shreya Rao|Varun Das|Nidhi Reddy|Aarav Mehta|Sneha Nair|Pavan Kumar|Neha Shah|Rahul Roy|Vani Iyer|Manoj Rao|Anu Paul|Ayaan Khan|Sana Ali|Ravi Teja|Maya Das|Karthik Dev|Divya Rao|Pranav Shah|Aditi Das|Kunal Jain|Ira Sen|Yash Reddy|Isha Rao|Jay Verma|Sia Nair|Naveen Rao|Mira Roy|Vinay Lal|Nisha Sen|Dev Paul|Anya Das|Aryan Sen|Kavita Roy|Siddharth Jain|Naina Patel|Suman Akula|Laya Shah|Nitin Raj|Ritu Dev|Sahil Khan|Siri Das|Gopal Rao|Jaya Singh|Vikram Das|Surya Roy|Priya Mehta|Manish Jain|Sara Rao'.split(
      '|',
    );
  const rooms = [],
    residents = [],
    payments = [],
    events = [];
  const used = [3, 3, 2, 3, 1, 3, 3, 2, 2, 3, 3, 0, 3, 2, 3, 3, 3, 1, 3, 3, 2, 3, 0, 2];
  let i = 0;
  used.forEach((count, k) => {
    const number = (1 + Math.floor(k / 8)) * 100 + 1 + (k % 8);
    rooms.push({ number, capacity: 3, blocked: number === 204 });
    for (let bed = 1; bed <= count; bed++) {
      const id = 101 + i,
        rate = [6500, 7000, 7500][Math.floor(k / 8)],
        name = names[i];
      const joined = day(-(38 + (i % 18)));
      residents.push({
        id,
        room: number,
        bed,
        name,
        phone: '00000' + String(id).padStart(5, '0'),
        rate,
        joined,
        departed: null,
      });
      const previous = monthNumber(today) - monthNumber(joined);
      if (previous)
        payments.push({
          id: 100 + i,
          resident: id,
          amount: rate * previous,
          method: 'UPI',
          room: number,
          paid: joined,
        });
      const amount = i % 5 === 4 ? 0 : i % 8 === 3 ? 3000 : rate;
      if (amount)
        payments.push({
          id: 970 - i,
          resident: id,
          amount,
          method: ['UPI', 'Cash', 'Bank transfer'][i % 3],
          room: number,
          paid: day(-Math.min(+today.slice(-2) - 1, Math.floor(i / 3))),
        });
      i++;
    }
  });
  payments.sort((a, b) => b.id - a.id);
  const tickets = [
    'Leaking washbasin tap',
    'Ceiling fan making noise',
    'Wi-Fi connection drops',
    'Replace corridor light',
    'Loose door handle',
    'Window latch repaired',
  ].map((title, i) => ({
    title,
    id: 501 - i,
    room: [103, 204, 306, 201, 302, 101][i],
    priority: ['High', 'Normal', 'High', 'Low', 'Normal', 'Normal'][i],
    created: day(-i),
    status: ['Open', 'In progress', 'Open', 'Open', 'In progress', 'Resolved'][i],
  }));
  const leaves = ['Family visit', 'University event', 'Travel home', 'Sports meet'].map(
    (reason, i) => ({
      id: 701 - i,
      resident: 104 + i * 2,
      start: day(i < 2 ? i + 1 : -1),
      end: day(4 + i),
      reason,
      status: i < 2 ? 'Pending' : 'Approved',
    }),
  );
  payments
    .slice(0, 4)
    .forEach((t) =>
      events.push({
        id: t.id,
        note: 'Recorded ₹' + t.amount + ' for ' + residents.find((p) => p.id === t.resident).name,
        created: t.paid,
      }),
    );
  events.push({ id: 501, note: 'Opened repair #501 for room 103', created: today });
  return { version: 0, today, rooms, residents, payments, tickets, leaves, events };
}
async function loadDesk() {
  if (server) {
    const response = await fetch('/api/desk', { cache: 'no-store' });
    if (response.redirected) {
      location.replace('/login');
      return;
    }
    if (!response.ok) throw Error('Could not load server data.');
    const state = await response.json();
    csrf = state.csrf;
    desk = state.data;
  } else {
    const saved = localStorage.getItem(key);
    desk = saved ? JSON.parse(saved) : sample();
    desk.today = todayIST();
    if (!saved) localStorage.setItem(key, JSON.stringify(desk));
  }
}

// Demo mutations mirror DeskService. All authenticated writes use the Java service.
function demoChange(c) {
  const next = structuredClone(desk),
    id = 1001 + desk.version,
    today = desk.today;
  const r = next.residents.find((p) => p.id === c.id && !p.departed);
  const room = next.rooms.find((v) => v.number === c.room);
  const require = (ok, msg) => {
    if (!ok) throw Error(msg);
  };
  if (['admit', 'move'].includes(c.action))
    require(vacancies().some((b) => b.room === c.room && b.bed === c.bed), 'Choose a vacant bed.');
  if (['move', 'checkout', 'pay', 'leave'].includes(c.action)) require(r, 'Select an active resident.');
  let note;
  switch (c.action) {
    case 'addRoom':
      require(!room &&
        c.room >= 101 &&
        c.room <= 999 &&
        c.room % 100 &&
        c.capacity >= 1 &&
        c.capacity <= 6, 'Use a new room number ending in 01–99.');
      next.rooms.push({ number: c.room, capacity: c.capacity, blocked: false });
      next.rooms.sort((a, b) => a.number - b.number);
      note = 'Added room ' + c.room;
      break;
    case 'block':
      require(!occupants(c.room).length, 'Move the residents first.');
      room.blocked = !room.blocked;
      note = (room.blocked ? 'Blocked' : 'Reopened') + ' room ' + c.room;
      break;
    case 'admit':
      require(c.name &&
        /^\d{10}$/.test(c.phone) &&
        c.rate > 0 &&
        c.rate <= 100000, 'Check the name, phone and rent.');
      require(!current().some(
        (p) => p.phone === c.phone,
      ), 'That phone already belongs to a current resident.');
      next.residents.unshift({
        id,
        name: c.name,
        phone: c.phone,
        rate: c.rate,
        room: c.room,
        bed: c.bed,
        joined: today,
        departed: null,
      });
      note = 'Checked in ' + c.name + ' to ' + slot(c);
      break;
    case 'move':
      note = 'Moved ' + r.name + ' from ' + slot(r) + ' to ' + slot(c);
      r.room = c.room;
      r.bed = c.bed;
      break;
    case 'checkout':
      require(!due(r), 'Clear outstanding rent before checkout.');
      r.departed = today;
      next.leaves
        .filter(
          (l) => l.resident === r.id && ['Approved', 'Pending'].includes(l.status) && l.end >= today,
        )
        .forEach((l) => (l.status = 'Cancelled'));
      note = 'Checked out ' + r.name + ' from ' + slot(r);
      break;
    case 'pay':
      require(Number.isInteger(c.amount) &&
        c.amount > 0 &&
        c.amount <= due(r), 'Payment must be positive and within the balance.');
      next.payments.unshift({
        id,
        resident: r.id,
        amount: c.amount,
        method: c.method,
        room: r.room,
        paid: today,
      });
      note = 'Recorded ₹' + c.amount + ' for ' + r.name + ' · receipt ' + id;
      break;
    case 'ticket':
      require(c.title && room, 'Enter a repair and a room.');
      next.tickets.unshift({
        id,
        title: c.title,
        priority: c.priority,
        room: c.room,
        created: today,
        status: 'Open',
      });
      note = 'Opened repair #' + id + ' for room ' + c.room;
      break;
    case 'advance': {
      const t = next.tickets.find((t) => t.id === c.id && t.status !== 'Resolved');
      require(t, 'Request already resolved.');
      t.status = t.status === 'Open' ? 'In progress' : 'Resolved';
      note = 'Repair #' + t.id + ' · ' + t.status;
      break;
    }
    case 'leave':
      require(c.reason && c.start >= today && c.end >= c.start, 'Check the reason and date range.');
      require(!desk.leaves.some(
        (l) =>
          l.resident === r.id &&
          ['Pending', 'Approved'].includes(l.status) &&
          l.start <= c.end &&
          l.end >= c.start,
      ), 'Existing leave overlaps these dates.');
      next.leaves.unshift({
        id,
        resident: r.id,
        start: c.start,
        end: c.end,
        reason: c.reason,
        status: 'Pending',
      });
      note = 'Leave requested for ' + r.name;
      break;
    case 'decide': {
      const l = next.leaves.find((l) => l.id === c.id && l.status === 'Pending');
      require(l, 'Select a pending leave request.');
      l.status = c.status;
      note = c.status + ' leave #' + l.id;
      break;
    }
    default:
      throw Error('Unknown action.');
  }
  next.events.unshift({ id, note, created: today });
  next.events = next.events.slice(0, 200);
  next.version++;
  return next;
}
async function commit(command) {
  if (server) {
    const result = await fetch('/api/desk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf },
      body: JSON.stringify({ ...command, version: desk.version }),
    });
    if (result.redirected || result.status === 403) {
      location.replace('/login');
      return;
    }
    if (result.status === 409) {
      await loadDesk();
      throw Error('The desk changed. Close and reopen this form.');
    }
    if (!result.ok) throw Error((await result.json()).message || 'Check your inputs and try again.');
    desk = await result.json();
  } else {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved?.version !== desk.version) {
      await loadDesk();
      throw Error('Changes in another tab. Please reopen the form.');
    }
    const next = demoChange(command);
    localStorage.setItem(key, JSON.stringify(next));
    desk = next;
  }
}
