import { apiFetch } from './apiClient';

export let CLIENT_ID = '';
let connection = null;

export function generateRoomId() {
  const characters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const random = crypto.getRandomValues(new Uint8Array(10));
  return `ROOM-${Array.from(random, (value) => characters[value & 31]).join('')}`;
}

export function isValidRoomId(roomId) {
  return typeof roomId === 'string' && /^(ROOM-)?[A-Z0-9]{3,12}$/i.test(roomId.trim());
}

export function normalizeRoomId(roomId) {
  const code = roomId.trim().toUpperCase();
  return code.startsWith('ROOM-') ? code : `ROOM-${code}`;
}

export function getRoomFromUrl() {
  return new URLSearchParams(window.location.hash.slice(1)).get('room');
}

export function getRoomInviteUrl(roomId) {
  return `${window.location.origin}${window.location.pathname}#room=${roomId}`;
}

export function getLatestRoomSnapshot(roomId) {
  return connection?.roomId === roomId ? connection.snapshot : null;
}

function roomRequest(session, action, body = {}, options = {}) {
  return apiFetch(`/api/collab/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ roomId: session.roomId, clientId: session.clientId, secret: session.secret, ...body }),
    ...options,
  }).then(async (response) => {
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) {
      throw Object.assign(new Error(data?.error || 'Live Room could not reach the server.'), { status: response.status });
    }
    return data;
  });
}

function updateRoom(session, data, initial = false) {
  if (connection !== session) return;
  session.cursor = data.cursor;
  session.onPeers(data.peers.filter((peer) => peer.clientId !== session.clientId));
  session.onTyping(data.peers.filter((peer) => peer.clientId !== session.clientId && peer.typing));
  for (const message of data.messages) session.onMessage(message, initial);
  if (data.snapshot) {
    const previous = session.snapshot?.id;
    session.snapshot = data.snapshot;
    if (data.snapshot.senderClientId !== session.clientId && data.snapshot.id !== previous) {
      session.onMessage(data.snapshot, initial);
    }
  }
}

function setStatus(session, status) {
  if (connection !== session || session.status === status) return;
  session.status = status;
  session.onStatus(status);
}

async function poll(session) {
  let delay = 700;
  let rejoin = false;
  while (connection === session) {
    const signal = AbortSignal.any([session.controller.signal, AbortSignal.timeout(18_000)]);
    try {
      const data = await (rejoin
        ? roomRequest(session, 'join', { user: session.user }, { signal })
        : roomRequest(session, 'poll', { since: session.cursor }, { signal }));
      updateRoom(session, data);
      setStatus(session, 'connected');
      delay = 700;
      rejoin = false;
    } catch (error) {
      if (connection !== session) return;
      if (error.status === 404) {
        setStatus(session, 'ended');
        session.onPeers([]);
        session.onTyping([]);
        return;
      }
      setStatus(session, 'reconnecting');
      session.onTyping([]);
      rejoin ||= error.status === 409;
      await new Promise((resolve) => setTimeout(resolve, delay));
      delay = Math.min(delay * 2, 5000);
    }
  }
}

export function joinCollabRoom(roomId, user, handlers, create = false) {
  const normalized = normalizeRoomId(roomId);
  if (connection?.roomId === normalized && ['connecting', 'connected', 'reconnecting'].includes(connection.status)) {
    return connection.joined;
  }
  leaveCollabRoom(false);
  CLIENT_ID = crypto.randomUUID();
  const session = {
    ...handlers, roomId: normalized, clientId: CLIENT_ID, secret: crypto.randomUUID(),
    user: user || { username: `Guest ${CLIENT_ID.slice(0, 4).toUpperCase()}`, avatarInitials: 'GT' },
    cursor: 0, controller: new AbortController(),
  };
  connection = session;
  session.joined = connectToRoom(session, create);
  return session.joined;
}

async function connectToRoom(session, create) {
  setStatus(session, 'connecting');
  try {
    const signal = AbortSignal.any([session.controller.signal, AbortSignal.timeout(18_000)]);
    const data = await roomRequest(session, 'join', { user: session.user, create }, { signal });
    if (connection !== session) return null;
    session.onJoined(session.roomId);
    updateRoom(session, data, true);
    setStatus(session, 'connected');
    void poll(session);
    return session.roomId;
  } catch (error) {
    if (connection !== session) return null;
    setStatus(session, 'disconnected');
    connection = null;
    throw error;
  }
}

async function publish(type, data) {
  const session = connection;
  if (session?.status !== 'connected') throw new Error('Wait for the room to connect before sending.');
  const payload = { message: { ...data, id: crypto.randomUUID(), type } };
  const send = () => roomRequest(session, 'publish', payload, {
    signal: AbortSignal.any([session.controller.signal, AbortSignal.timeout(10_000)]),
  });
  const result = await send().catch((error) => {
    if (type !== 'CHAT_MESSAGE' || connection !== session || (error.status && error.status < 500)) throw error;
    return send();
  });
  if (connection !== session) throw new Error('The active room changed.');
  return result.message;
}

export async function broadcastWorkspaceChanges(files, folders, note = '') {
  const message = await publish('PUSH_WORKSPACE', {
    files: files.map((file) => ({
      id: file.id,
      name: file.name,
      content: file.isLocked
        ? (file.content?.startsWith('ENC::') ? file.content : '🔒 [Password Protected File]')
        : file.content,
      language: file.language,
      isLocked: Boolean(file.isLocked),
    })),
    folders,
    note: note || `Updated ${files.length} workspace file(s)`,
  });
  connection.snapshot = message;
  return message;
}

export function sendRoomChatMessage(text, codeSnippet) {
  return publish('CHAT_MESSAGE', { text, codeSnippet });
}

export function sendRoomTyping(isTyping) {
  if (connection?.status === 'connected') void publish('USER_TYPING', { isTyping }).catch(() => {});
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', (event) => {
    if (!event.persisted) leaveCollabRoom(false);
  });
}

export function leaveCollabRoom(clearUrl = true) {
  const session = connection;
  connection = null;
  if (session) {
    session.controller.abort();
    void roomRequest(session, 'leave', {}, { keepalive: true }).catch(() => {});
  }
  if (clearUrl && getRoomFromUrl()) {
    history.replaceState(null, document.title, window.location.pathname + window.location.search);
  }
}
