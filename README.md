# Pulse Chat (Real-Time Channels)

A real-time chat application with channels, participant lists, user search, and owner controls. Identity is stored in the browser (no passwords). The backend is in-memory and structured to be swapped with a database later.

## Requirements
- Node.js 18+ (for `crypto.randomUUID` on the client)
- npm

## Setup
```bash
npm install
npm run install:all
```

## Run (dev)
```bash
npm run dev
```

- Client: `http://localhost:5173`
- Server: `http://localhost:3001`

Optional environment variables:
- `CLIENT_ORIGIN` (server): allowed CORS origin (default `http://localhost:5173`)
- `VITE_SERVER_URL` (client): Socket.IO server URL (default `http://localhost:3001`)

## Architecture Overview
- `/server`: Express + Socket.IO. Keeps in-memory maps for users, channels, memberships, and messages.
- `/client`: React + Vite. Uses a socket singleton and sessionStorage for user identity per tab.
- Channel membership is private per user. The sidebar shows only channels you belong to, and new users must be invited.

## Real-time Events
Client → Server:
- `auth:init` `{ userId, name, color }`
- `channel:create` `{ name, description }`
- `channel:join` `{ channelId }`
- `channel:leave` `{ channelId }`
- `channel:add` `{ channelId, targetUserId }` (invitation; adds user as a member)
- `channel:kick` `{ channelId, targetUserId }`
- `message:send` `{ channelId, text }`
- `user:search` `{ query }`

Server → Client:
- `channels:list` `[ { id, name, description, ownerId, createdAt, memberCount } ]`
- `channel:state` `{ channelId, name, description, ownerId, participants, messages }`
- `message:new` `{ channelId, message }`
- `participants:update` `{ channelId, participants }`
- `user:searchResults` `[ { userId, name, color, online } ]`
- `channel:kicked` `{ channelId, reason }`
- `error` `{ code, message }`

## Notes on User Search
- Search runs against all known users since server start.
- Invited users are added to the channel immediately; if they are online, they are joined to the room right away.

## Input Validation
- Display name: 2-32 characters
- Channel name: 2-40 characters
- Message length: 1-500 characters

## Folder Structure
```
/README.md
/package.json
/server
  /src
/client
  /src
```
