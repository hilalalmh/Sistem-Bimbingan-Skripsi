// Notifikasi real-time (Server-Sent Events).
// Registry klien SSE per user; route-route memanggil notify() untuk "menolak" refresh ke dashboard.
// Semua pesan dikirim lewat event 'message' (data-only) agar satu listener sederhana di klien.

const clients = new Map(); // userId -> Set<Response>

function subscribe(userId, res) {
  let set = clients.get(userId);
  if (!set) { set = new Set(); clients.set(userId, set); }
  set.add(res);
  res._sibingPing = setInterval(() => {
    try { res.write(': ping\n\n'); } catch (e) { /* sambungan putus */ }
  }, 25000);
  return res;
}

function unsubscribe(userId, res) {
  const set = clients.get(userId);
  if (!set) return;
  if (res._sibingPing) clearInterval(res._sibingPing);
  set.delete(res);
  if (set.size === 0) clients.delete(userId);
}

// event: 'bimbingan' | 'analisis' | 'penugasan'
function notify(event, userIds, payload) {
  const targets = Array.isArray(userIds) ? userIds : [userIds];
  if (!targets.length) return;
  const data = JSON.stringify({ event, ...(payload || {}), at: new Date().toISOString() });
  for (const uid of targets) {
    const set = clients.get(uid);
    if (!set) continue;
    for (const res of set) {
      try { res.write(`data: ${data}\n\n`); } catch (e) { /* abaikan; akan dibersihkan via close */ }
    }
  }
}

function count() { return clients.size; }

module.exports = { subscribe, unsubscribe, notify, count };