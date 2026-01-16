import express from 'express';
import http from 'http';
import cors from 'cors';
import { Server } from 'socket.io';
import { randomUUID } from 'crypto';
import {
  upsertUser,
  setUserOnline,
  bindSocket,
  unbindSocket,
  getUserIdBySocket,
  getUser,
  listUsers,
  createChannel,
  getChannel,
  listChannelsForUser,
  addMember,
  removeMember,
  addMessage,
  getChannelState,
  getChannelParticipants,
  isMember,
  isOwner,
  getChannelsByMember,
  MAX_MESSAGES,
} from './store.js';

const PORT = process.env.PORT || 3001;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

const app = express();
app.use(cors({ origin: CLIENT_ORIGIN, credentials: true }));
app.get('/health', (req, res) => {
  res.json({ ok: true });
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: CLIENT_ORIGIN, credentials: true },
});

const emitChannelsListToUser = (userId) => {
  io.to(getUserRoom(userId)).emit('channels:list', listChannelsForUser(userId));
};

const emitChannelsListToMembers = (channelId) => {
  const channel = getChannel(channelId);
  if (!channel) return;
  channel.members.forEach((memberId) => {
    emitChannelsListToUser(memberId);
  });
};

const emitParticipantsUpdate = (channelId) => {
  const participants = getChannelParticipants(channelId);
  io.to(channelId).emit('participants:update', { channelId, participants });
};

const emitUserListUpdate = () => {
  io.emit(
    'users:list',
    listUsers().map((user) => ({
      userId: user.userId,
      name: user.name,
      color: user.color,
      online: user.online,
    }))
  );
};

const getUserRoom = (userId) => `user:${userId}`;

const joinUserRoom = (socket, userId) => {
  socket.join(getUserRoom(userId));
};

const sendError = (socket, code, message) => {
  socket.emit('error', { code, message });
};

const validateName = (name) =>
  typeof name === 'string' && name.trim().length >= 2 && name.trim().length <= 32;
const validateMessage = (text) =>
  typeof text === 'string' && text.trim().length > 0 && text.trim().length <= 500;
const validateChannelName = (name) =>
  typeof name === 'string' && name.trim().length >= 2 && name.trim().length <= 40;

io.on('connection', (socket) => {
  // Socket events are documented in README.md. This block implements the core flow:
  // auth:init, channel:create/join/leave/add/kick, message:send, user:search.
  socket.on('auth:init', (payload) => {
    const { userId, name, color } = payload || {};
    if (!userId || !validateName(name)) {
      sendError(socket, 'AUTH_INVALID', 'Invalid user data.');
      return;
    }

    const user = upsertUser({ userId, name: name.trim(), color: color || '#7F8FFF' });
    bindSocket(socket.id, userId);
    socket.data.userId = userId;
    joinUserRoom(socket, userId);

    setUserOnline(userId, true);
    emitUserListUpdate();

    socket.emit('channels:list', listChannelsForUser(userId));
    socket.emit('users:list', listUsers());
  });

  socket.on('channel:create', (payload) => {
    const userId = socket.data.userId;
    if (!userId) return;

    const { name, description } = payload || {};
    if (!validateChannelName(name)) {
      sendError(socket, 'CHANNEL_INVALID', 'Channel name must be 2-40 characters.');
      return;
    }

    const channel = createChannel({
      name: name.trim(),
      description: typeof description === 'string' ? description.trim() : '',
      ownerId: userId,
    });

    addMember(channel.id, userId);
    socket.join(channel.id);
    emitChannelsListToUser(userId);

    socket.emit('channel:state', getChannelState(channel.id));
    emitParticipantsUpdate(channel.id);
  });

  socket.on('channel:join', (payload) => {
    const userId = socket.data.userId;
    if (!userId) return;
    const { channelId } = payload || {};
    const channel = getChannel(channelId);
    if (!channel) {
      sendError(socket, 'CHANNEL_NOT_FOUND', 'Channel does not exist.');
      return;
    }
    if (!isMember(channelId, userId)) {
      sendError(socket, 'CHANNEL_FORBIDDEN', 'You are not invited to this channel.');
      return;
    }

    addMember(channelId, userId);
    socket.join(channelId);

    socket.emit('channel:state', getChannelState(channelId));
    emitParticipantsUpdate(channelId);
    emitChannelsListToUser(userId);
  });

  socket.on('channel:leave', (payload) => {
    const userId = socket.data.userId;
    if (!userId) return;
    const { channelId } = payload || {};
    const channel = getChannel(channelId);
    if (!channel) return;

    removeMember(channelId, userId);
    socket.leave(channelId);
    emitParticipantsUpdate(channelId);
    emitChannelsListToUser(userId);
  });

  socket.on('channel:add', (payload) => {
    const userId = socket.data.userId;
    if (!userId) return;
    const { channelId, targetUserId } = payload || {};
    if (!channelId || !targetUserId) {
      sendError(socket, 'ADD_INVALID', 'Invalid add request.');
      return;
    }

    if (!isMember(channelId, userId)) {
      sendError(socket, 'ADD_FORBIDDEN', 'You are not a member of this channel.');
      return;
    }

    const target = getUser(targetUserId);
    if (!target) {
      sendError(socket, 'ADD_NOT_FOUND', 'User is not known to the server.');
      return;
    }

    addMember(channelId, targetUserId);
    const targetSocketId = Array.from(io.sockets.sockets.values()).find(
      (s) => s.data.userId === targetUserId
    )?.id;

    if (targetSocketId) {
      io.sockets.sockets.get(targetSocketId)?.join(channelId);
      io.to(targetSocketId).emit('channel:state', getChannelState(channelId));
    }

    emitParticipantsUpdate(channelId);
    emitChannelsListToMembers(channelId);
  });

  socket.on('channel:kick', (payload) => {
    const userId = socket.data.userId;
    if (!userId) return;
    const { channelId, targetUserId } = payload || {};
    if (!channelId || !targetUserId) {
      sendError(socket, 'KICK_INVALID', 'Invalid kick request.');
      return;
    }

    if (!isOwner(channelId, userId)) {
      sendError(socket, 'KICK_FORBIDDEN', 'Only the channel owner can remove users.');
      return;
    }

    if (!isMember(channelId, targetUserId)) {
      sendError(socket, 'KICK_NOT_MEMBER', 'User is not in this channel.');
      return;
    }

    removeMember(channelId, targetUserId);

    const targetSocket = Array.from(io.sockets.sockets.values()).find(
      (s) => s.data.userId === targetUserId
    );
    if (targetSocket) {
      targetSocket.leave(channelId);
      targetSocket.emit('channel:kicked', {
        channelId,
        reason: 'Removed by channel owner.',
      });
    }

    emitParticipantsUpdate(channelId);
    emitChannelsListToMembers(channelId);
  });

  socket.on('message:send', (payload) => {
    const userId = socket.data.userId;
    if (!userId) return;
    const { channelId, text } = payload || {};
    if (!validateMessage(text)) {
      sendError(socket, 'MESSAGE_INVALID', 'Message must be 1-500 characters.');
      return;
    }
    if (!isMember(channelId, userId)) {
      sendError(socket, 'MESSAGE_FORBIDDEN', 'You are not in this channel.');
      return;
    }

    const user = getUser(userId);
    const message = {
      id: randomUUID(),
      channelId,
      text: text.trim(),
      senderId: user.userId,
      senderName: user.name,
      senderColor: user.color,
      createdAt: new Date().toISOString(),
    };

    addMessage(channelId, message);
    io.to(channelId).emit('message:new', { channelId, message });
  });

  socket.on('user:search', (payload) => {
    const userId = socket.data.userId;
    if (!userId) return;
    const query = (payload?.query || '').toLowerCase();
    const results = listUsers()
      .filter((user) => user.name.toLowerCase().includes(query))
      .map((user) => ({
        userId: user.userId,
        name: user.name,
        color: user.color,
        online: user.online,
      }));
    socket.emit('user:searchResults', results);
  });

  socket.on('disconnect', () => {
    const userId = getUserIdBySocket(socket.id);
    unbindSocket(socket.id);
    if (!userId) return;
    setUserOnline(userId, false);

    const channelsForUser = getChannelsByMember(userId);
    channelsForUser.forEach((channelId) => {
      emitParticipantsUpdate(channelId);
    });

    emitUserListUpdate();
  });
});

server.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
  console.log(`Keeping last ${MAX_MESSAGES} messages per channel.`);
});
