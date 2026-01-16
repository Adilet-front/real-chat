# Developer Notes

This project is a real-time chat app with private channels and invitation-based membership. The backend is in-memory and can be swapped for a database later.

## What Every Developer Should Know

- Channels are private per user; only members see them and can join.
- Invitations are handled via `channel:add` and immediately add membership.
- The server enforces membership for `channel:join` and `message:send`.
- Users are identified by `{ userId, name, color }` stored in sessionStorage per tab.
- Online status is tracked per socket connection and affects presence lists.

## Key Behaviors

- Channel owners can remove members via `channel:kick`.
- Messages are stored in memory (last 100 per channel).
- Participants lists show only online members.

## Where to Look

- Socket event handlers: `server/src/index.js`
- In-memory store and models: `server/src/store.js`
- Client state and UI: `client/src/App.jsx`
- Socket client setup: `client/src/socket.js`

## Environment Variables

- `CLIENT_ORIGIN`: CORS origin for the server (default `http://localhost:5173`)
- `VITE_SERVER_URL`: Socket server URL for the client (default `http://localhost:3001`)

UI → state → socket → server → store

UI (React components)
App.jsx renders screens: auth, channel list, chat, participants.
UI handlers (buttons/forms) call functions: handleCreateChannel, handleSendMessage, handleAddUser.

State (React useState/useMemo)
Stores user, channels, channelStates, activeChannelId, searchResults.
Feeds data to the UI and decides what to show.
Updates from socket events (channels:list, message:new, participants:update).

Socket (client)
socket.js creates a single Socket.IO client.
App.jsx subscribes to events: channel:state, message:new, user:searchResults.
Sends: socket.emit('message:send', ...), socket.emit('channel:add', ...).

Server (Socket.IO + Express)
index.js receives client events and validates them.
Checks membership, owner permissions, and text length.
Generates responses and broadcasts to rooms.

Store (in-memory)
store.js keeps data in Map and Set.
Functions: createChannel, addMember, addMessage, listChannelsForUser.
No DB yet; everything is in memory.
