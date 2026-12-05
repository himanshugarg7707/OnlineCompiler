import { Router } from 'express';

const router = Router();
const rooms = new Map();
const roomLifetime = 30 * 60_000;
const peerLifetime = 50_000;
const roomPattern = /^ROOM-[A-Z0-9]{3,12}$/;
const clientPattern = /^[a-f0-9-]{36}$/i;
const allowedTypes = new Set(['CHAT_MESSAGE', 'USER_TYPING', 'PUSH_WORKSPACE']);

function getRoom(roomId) {
  const now = Date.now();
  for (const [id, room] of rooms) {
    if (now - room.lastActive > roomLifetime) rooms.delete(id);
  }
  return rooms.get(roomId);
}

function prunePeers(room) {
  const now = Date.now();
  for (const [id, peer] of room.peers) {
    if (now - peer.lastSeen > peerLifetime) room.peers.delete(id);
  }
}

function roomData(room, since) {
  const now = Date.now();
  prunePeers(room);
  return {
    cursor: room.cursor,
    messages: room.chat.filter(({ seq }) => seq > since),
    peers: Array.from(room.peers, ([clientId, peer]) => ({
      ...peer.user, clientId, typing: peer.typingUntil > now,
    })),
    snapshot: room.snapshot?.seq > since ? room.snapshot : null,
  };
}

function notify(room) {
  room.cursor++;
  for (const wake of room.waiters) wake();
}

function filterProfile(profile) {
  return {
    username: typeof profile?.username === 'string' ? profile.username.trim().slice(0, 40) || 'Guest' : 'Guest',
    avatarInitials: typeof profile?.avatarInitials === 'string' ? profile.avatarInitials.slice(0, 3) : 'GT',
    avatarColor: /^#[a-f0-9]{6}$/i.test(profile?.avatarColor || '') ? profile.avatarColor : '#00d4ff',
  };
}

function member(req, res, next) {
  const { roomId, clientId, secret } = req.body || {};
  const room = getRoom(roomId);
  if (!room) return res.status(404).json({ error: 'This room has ended.' });
  prunePeers(room);
  const peer = room.peers.get(clientId);
  if (!peer || peer.secret !== secret) return res.status(409).json({ error: 'Reconnect to this room.' });
  room.lastActive = peer.lastSeen = Date.now();
  req.room = room;
  req.peer = peer;
  next();
}

router.post('/join', (req, res) => {
  const { roomId, clientId, secret, user, create } = req.body || {};
  if (!roomPattern.test(roomId || '') || !clientPattern.test(clientId || '') || !clientPattern.test(secret || '')) {
    return res.status(400).json({ error: 'Invalid room code or connection.' });
  }
  let room = getRoom(roomId);
  if (room && create && room.peers.get(clientId)?.secret !== secret) {
    return res.status(409).json({ error: 'That room code is in use. Create another room.' });
  }
  if (!room) {
    if (!create) return res.status(404).json({ error: 'Room not found. Check the code or ask for a new invite.' });
    if (rooms.size >= 64) return res.status(503).json({ error: 'Room capacity reached. Try again shortly.' });
    room = { lastActive: Date.now(), cursor: 0, peers: new Map(), chat: [], snapshot: null, waiters: new Set() };
    rooms.set(roomId, room);
  }
  prunePeers(room);
  const previous = room.peers.get(clientId);
  if (previous && previous.secret !== secret) return res.status(409).json({ error: 'Connection is already in use.' });
  if (!previous && room.peers.size >= 32) return res.status(409).json({ error: 'This room is full.' });
  room.lastActive = Date.now();
  room.peers.set(clientId, { user: filterProfile(user), secret, lastSeen: room.lastActive, typingUntil: 0 });
  notify(room);
  res.json(roomData(room, 0));
});

router.post('/poll', member, (req, res) => {
  const { room } = req;
  const requested = Number(req.body.since);
  const since = Number.isSafeInteger(requested) && requested >= 0 && requested <= room.cursor ? requested : 0;
  if (room.cursor > since) return res.json(roomData(room, since));
  if (room.waiters.size >= 64) return res.status(429).json({ error: 'Too many room connections.' });

  function cleanup() {
    clearTimeout(timer);
    room.waiters.delete(send);
    res.off('close', cleanup);
  }
  function send() {
    cleanup();
    if (!res.destroyed) res.json(roomData(room, since));
  }

  const timer = setTimeout(send, 8_000);
  room.waiters.add(send);
  res.once('close', cleanup);
});

router.post('/publish', member, (req, res) => {
  const { room, peer } = req;
  const { clientId, message } = req.body;
  if (!message || !allowedTypes.has(message.type)) return res.status(400).json({ error: 'Invalid room message.' });
  if (message.type === 'USER_TYPING') {
    const typingUntil = peer.typingUntil;
    peer.typingUntil = message.isTyping === true ? Date.now() + 4_000 : 0;
    if (!!peer.typingUntil !== !!typingUntil || typingUntil < Date.now()) notify(room);
    return res.json({ ok: true });
  }
  if (!clientPattern.test(message.id || '')) return res.status(400).json({ error: 'Invalid message ID.' });
  const existing = room.chat.find((event) => event.id === message.id && event.senderClientId === clientId);
  if (existing) return res.json({ message: existing });
  const now = Date.now();
  const data = { id: message.id, type: message.type, senderClientId: clientId, sender: peer.user, timestamp: now, seq: room.cursor + 1 };
  if (message.type === 'CHAT_MESSAGE') {
    const text = typeof message.text === 'string' ? message.text.trim().slice(0, 4000) : '';
    const snippet = message.codeSnippet;
    const codeSnippet = typeof snippet?.code === 'string' && typeof snippet?.fileName === 'string'
      ? { code: snippet.code.slice(0, 1500), fileName: snippet.fileName.slice(0, 140) }
      : null;
    if (!text && !codeSnippet) return res.status(400).json({ error: 'Write a message or attach code.' });
    Object.assign(data, { text, codeSnippet });
    peer.typingUntil = 0;
    room.chat.push(data);
    if (room.chat.length > 100) room.chat.shift();
  } else {
    if (!Array.isArray(message.files) || message.files.length > 100 ||
        message.files.some((file) => typeof file?.name !== 'string' || typeof file?.content !== 'string')) {
      return res.status(400).json({ error: 'Invalid workspace files.' });
    }
    Object.assign(data, {
      files: message.files,
      folders: Array.isArray(message.folders) ? message.folders.filter((folder) => typeof folder === 'string') : [],
      note: typeof message.note === 'string' ? message.note.slice(0, 240) : '',
    });
    room.snapshot = data;
  }
  notify(room);
  res.json({ message: data });
});

router.post('/leave', member, (req, res) => {
  req.room.peers.delete(req.body.clientId);
  notify(req.room);
  res.json({ ok: true });
});

export default router;
