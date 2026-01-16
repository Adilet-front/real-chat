# Architecture

## Overview
Pulse Chat is a real-time web application built on a simple client/server split. The client is a React SPA using Socket.IO for live updates. The server is an Express app with Socket.IO and in-memory stores.

## Components
- Client (React + Vite): renders UI, manages local session state, and sends socket events.
- Server (Express + Socket.IO): validates inputs, manages users/channels/memberships, and broadcasts events.
- In-memory Store: a lightweight data layer that isolates state from socket handlers.

## Data Model (In Memory)
- User: `{ userId, name, color, online, lastSeenAt }`
- Channel: `{ id, name, description, ownerId, createdAt, members(Set), messages[] }`
- Message: `{ id, channelId, text, senderId, senderName, senderColor, createdAt }`

## Event Flow
1. Client connects and sends `auth:init`.
2. Server registers the user, joins a private user room, and returns `channels:list`.
3. User creates a channel or is invited.
4. Membership changes emit `participants:update` and updated `channels:list`.
5. Messages are sent with `message:send` and broadcast as `message:new`.

## Membership Rules
- Channels are private; only members receive `channels:list` entries for them.
- `channel:join` is allowed only for members.
- `channel:add` invites (adds) a user; if online, they are joined immediately.
- `channel:kick` is restricted to channel owner only.

## Extensibility Notes
- Swap the in-memory store with a database by replacing functions in `server/src/store.js`.
- Add persistence by writing snapshots or events to disk.
- Add authentication by replacing the simple localStorage identity flow.
