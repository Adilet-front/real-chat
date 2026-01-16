import { randomUUID } from 'crypto';

const MAX_MESSAGES = 100;

const users = new Map();
const userSockets = new Map();
const channels = new Map();

export function upsertUser({ userId, name, color }) {
  const existing = users.get(userId);
  const user = {
    userId,
    name,
    color,
    online: true,
    lastSeenAt: new Date().toISOString(),
  };
  users.set(userId, { ...existing, ...user });
  return users.get(userId);
}

export function setUserOnline(userId, online) {
  const user = users.get(userId);
  if (!user) return null;
  user.online = online;
  user.lastSeenAt = new Date().toISOString();
  users.set(userId, user);
  return user;
}

export function bindSocket(socketId, userId) {
  userSockets.set(socketId, userId);
}

export function unbindSocket(socketId) {
  userSockets.delete(socketId);
}

export function getUserIdBySocket(socketId) {
  return userSockets.get(socketId);
}

export function getUser(userId) {
  return users.get(userId);
}

export function listUsers() {
  return Array.from(users.values());
}

export function createChannel({ name, description, ownerId }) {
  const id = randomUUID();
  const channel = {
    id,
    name,
    description: description || '',
    ownerId,
    createdAt: new Date().toISOString(),
    members: new Set(),
    messages: [],
  };
  channels.set(id, channel);
  return channel;
}

export function getChannel(channelId) {
  return channels.get(channelId);
}

export function listChannelsForUser(userId) {
  return Array.from(channels.values())
    .filter((channel) => channel.members.has(userId))
    .map((channel) => ({
      id: channel.id,
      name: channel.name,
      description: channel.description,
      ownerId: channel.ownerId,
      createdAt: channel.createdAt,
      memberCount: channel.members.size,
    }));
}

export function addMember(channelId, userId) {
  const channel = channels.get(channelId);
  if (!channel) return null;
  channel.members.add(userId);
  return channel;
}

export function removeMember(channelId, userId) {
  const channel = channels.get(channelId);
  if (!channel) return null;
  channel.members.delete(userId);
  return channel;
}

export function getChannelParticipants(channelId) {
  const channel = channels.get(channelId);
  if (!channel) return [];
  return Array.from(channel.members)
    .map((userId) => users.get(userId))
    .filter((user) => user && user.online)
    .map((user) => ({
      userId: user.userId,
      name: user.name,
      color: user.color,
      online: user.online,
    }));
}

export function addMessage(channelId, message) {
  const channel = channels.get(channelId);
  if (!channel) return null;
  channel.messages.push(message);
  if (channel.messages.length > MAX_MESSAGES) {
    channel.messages.splice(0, channel.messages.length - MAX_MESSAGES);
  }
  return channel;
}

export function getChannelState(channelId) {
  const channel = channels.get(channelId);
  if (!channel) return null;
  return {
    channelId: channel.id,
    name: channel.name,
    description: channel.description,
    ownerId: channel.ownerId,
    participants: getChannelParticipants(channelId),
    messages: channel.messages,
  };
}

export function removeUserFromAllChannels(userId) {
  const affected = [];
  channels.forEach((channel) => {
    if (channel.members.has(userId)) {
      affected.push(channel.id);
    }
  });
  return affected;
}

export function isMember(channelId, userId) {
  const channel = channels.get(channelId);
  if (!channel) return false;
  return channel.members.has(userId);
}

export function isOwner(channelId, userId) {
  const channel = channels.get(channelId);
  if (!channel) return false;
  return channel.ownerId === userId;
}

export function getChannelsByMember(userId) {
  return Array.from(channels.values())
    .filter((channel) => channel.members.has(userId))
    .map((channel) => channel.id);
}

export { MAX_MESSAGES };
