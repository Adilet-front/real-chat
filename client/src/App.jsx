import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getSocket, resetSocket } from './socket.js';
import { clearUser, loadUser, saveUser } from './storage.js';

const DEFAULT_COLOR = '#FF8A5C';

const formatTime = (iso) =>
  new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

const randomColor = () => {
  const colors = ['#FF8A5C', '#4FB286', '#2F6FFF', '#C26DBC', '#F3B700'];
  return colors[Math.floor(Math.random() * colors.length)];
};

export default function App() {
  const [user, setUser] = useState(() => loadUser());
  const [channels, setChannels] = useState([]);
  const [channelStates, setChannelStates] = useState({});
  const [activeChannelId, setActiveChannelId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [error, setError] = useState('');
  const [connectionStatus, setConnectionStatus] = useState('disconnected');

  const socketRef = useRef(null);
  const activeChannel = channelStates[activeChannelId];

  useEffect(() => {
    if (!user) return;

    const socket = getSocket();
    socketRef.current = socket;
    socket.connect();
    setConnectionStatus('connecting');

    socket.on('connect', () => {
      setConnectionStatus('connected');
      socket.emit('auth:init', user);
    });

    socket.on('disconnect', () => {
      setConnectionStatus('disconnected');
    });

    socket.on('channels:list', (data) => {
      setChannels(data || []);
    });

    socket.on('channel:state', (state) => {
      if (!state?.channelId) return;
      setChannelStates((prev) => ({
        ...prev,
        [state.channelId]: {
          ...(prev[state.channelId] || {}),
          ...state,
        },
      }));
      setActiveChannelId((prev) => prev || state.channelId);
    });

    socket.on('message:new', ({ channelId, message }) => {
      if (!channelId || !message) return;
      setChannelStates((prev) => {
        const existing = prev[channelId] || { messages: [] };
        return {
          ...prev,
          [channelId]: {
            ...existing,
            messages: [...(existing.messages || []), message],
          },
        };
      });
    });

    socket.on('participants:update', ({ channelId, participants }) => {
      if (!channelId) return;
      setChannelStates((prev) => ({
        ...prev,
        [channelId]: {
          ...(prev[channelId] || {}),
          participants: participants || [],
        },
      }));
    });

    socket.on('user:searchResults', (results) => {
      setSearchResults(results || []);
    });

    socket.on('channel:kicked', ({ channelId, reason }) => {
      setChannelStates((prev) => {
        const next = { ...prev };
        delete next[channelId];
        return next;
      });
      setActiveChannelId((prev) => (prev === channelId ? null : prev));
      setError(reason || 'You were removed from the channel.');
    });

    socket.on('error', (payload) => {
      if (payload?.message) {
        setError(payload.message);
      }
    });

    return () => {
      resetSocket();
    };
  }, [user]);

  useEffect(() => {
    if (!searchQuery || !socketRef.current) {
      setSearchResults([]);
      return;
    }

    const timeout = setTimeout(() => {
      socketRef.current.emit('user:search', { query: searchQuery });
    }, 200);

    return () => clearTimeout(timeout);
  }, [searchQuery]);

  const handleAuth = (data) => {
    const newUser = {
      userId: crypto.randomUUID(),
      name: data.name,
      color: data.color || randomColor(),
    };
    saveUser(newUser);
    setUser(newUser);
  };

  const handleLogout = () => {
    clearUser();
    setUser(null);
    setChannels([]);
    setChannelStates({});
    setActiveChannelId(null);
  };

  const handleCreateChannel = (event) => {
    event.preventDefault();
    const form = event.target;
    const name = form.elements.channelName.value.trim();
    const description = form.elements.channelDescription.value.trim();

    if (!name) return;

    socketRef.current.emit('channel:create', { name, description });
    form.reset();
  };

  const handleJoinChannel = (channelId) => {
    if (!channelId || !socketRef.current) return;
    setActiveChannelId(channelId);
    socketRef.current.emit('channel:join', { channelId });
  };

  const handleLeaveChannel = () => {
    if (!activeChannelId || !socketRef.current) return;
    socketRef.current.emit('channel:leave', { channelId: activeChannelId });
    setChannelStates((prev) => {
      const next = { ...prev };
      delete next[activeChannelId];
      return next;
    });
    setActiveChannelId(null);
  };

  const handleSendMessage = (event) => {
    event.preventDefault();
    const form = event.target;
    const text = form.elements.message.value.trim();
    if (!text || !activeChannelId) return;
    socketRef.current.emit('message:send', { channelId: activeChannelId, text });
    form.reset();
  };

  const handleAddUser = (targetUserId) => {
    if (!activeChannelId || !targetUserId) return;
    socketRef.current.emit('channel:add', {
      channelId: activeChannelId,
      targetUserId,
    });
  };

  const handleKickUser = (targetUserId) => {
    if (!activeChannelId || !targetUserId) return;
    socketRef.current.emit('channel:kick', {
      channelId: activeChannelId,
      targetUserId,
    });
  };

  const memberIds = useMemo(() => {
    const participants = activeChannel?.participants || [];
    return new Set(participants.map((participant) => participant.userId));
  }, [activeChannel]);

  if (!user) {
    return <AuthScreen onSubmit={handleAuth} />;
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="profile-card">
          <div className="avatar" style={{ background: user.color }}>
            {user.name.slice(0, 1).toUpperCase()}
          </div>
          <div>
            <p className="profile-name">{user.name}</p>
            <p className="profile-meta">Status: {connectionStatus}</p>
          </div>
          <button className="ghost-button" onClick={handleLogout}>
            Reset
          </button>
        </div>

        <div className="section-header">
          <h2>Channels</h2>
        </div>
        <div className="channel-list">
          {channels.map((channel) => {
            const isActive = channel.id === activeChannelId;
            const isJoined = !!channelStates[channel.id];
            return (
              <button
                key={channel.id}
                className={`channel-item ${isActive ? 'active' : ''}`}
                onClick={() => handleJoinChannel(channel.id)}
              >
                <div>
                  <p className="channel-name">{channel.name}</p>
                  <p className="channel-meta">
                    {channel.description || 'No description'}
                  </p>
                </div>
                <span className="pill">{isJoined ? 'Open' : 'Join'}</span>
              </button>
            );
          })}
        </div>

        <form className="create-channel" onSubmit={handleCreateChannel}>
          <h3>Create Channel</h3>
          <label>
            Name
            <input name="channelName" placeholder="Design Standup" required />
          </label>
          <label>
            Description
            <input name="channelDescription" placeholder="Optional" />
          </label>
          <button className="primary-button" type="submit">
            Create
          </button>
        </form>
      </aside>

      <main className="main-area">
        {activeChannel ? (
          <>
            <header className="channel-header">
              <div>
                <h1>{activeChannel.name}</h1>
                <p>{activeChannel.description || 'No description yet.'}</p>
              </div>
              <div className="header-actions">
                <button className="ghost-button" onClick={handleLeaveChannel}>
                  Leave channel
                </button>
              </div>
            </header>

            <section className="chat-grid">
              <div className="message-panel">
                <div className="message-list">
                  {(activeChannel.messages || []).map((message) => (
                    <div key={message.id} className="message-row">
                      <div
                        className="avatar small"
                        style={{ background: message.senderColor }}
                      >
                        {message.senderName.slice(0, 1).toUpperCase()}
                      </div>
                      <div className="message-body">
                        <div className="message-meta">
                          <span className="message-author">
                            {message.senderName}
                          </span>
                          <span className="message-time">
                            {formatTime(message.createdAt)}
                          </span>
                        </div>
                        <p>{message.text}</p>
                      </div>
                    </div>
                  ))}
                </div>

                <form className="composer" onSubmit={handleSendMessage}>
                  <input
                    name="message"
                    placeholder="Write a message..."
                    autoComplete="off"
                    maxLength={500}
                    required
                  />
                  <button className="primary-button" type="submit">
                    Send
                  </button>
                </form>
              </div>

              <aside className="participants-panel">
                <div className="panel-header">
                  <h3>Participants</h3>
                  <span className="count">{memberIds.size}</span>
                </div>
                <div className="participant-list">
                  {(activeChannel.participants || []).map((participant) => {
                    const isOwner = participant.userId === activeChannel.ownerId;
                    return (
                      <div key={participant.userId} className="participant">
                        <div className="participant-info">
                          <span
                            className="avatar small"
                            style={{ background: participant.color }}
                          >
                            {participant.name.slice(0, 1).toUpperCase()}
                          </span>
                          <div>
                            <p>{participant.name}</p>
                            <p className="participant-meta">
                              {isOwner ? 'Owner' : 'Member'}
                            </p>
                          </div>
                        </div>
                        {activeChannel.ownerId === user.userId &&
                        participant.userId !== user.userId ? (
                          <button
                            className="link-button"
                            onClick={() => handleKickUser(participant.userId)}
                          >
                            Remove
                          </button>
                        ) : null}
                      </div>
                    );
                  })}
                </div>

                <div className="panel-divider"></div>

                <div className="search-panel">
                  <h4>Add people</h4>
                  <input
                    placeholder="Search by name"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                  />
                  <div className="search-results">
                    {searchResults.map((result) => {
                      const alreadyMember = memberIds.has(result.userId);
                      const canAdd = !alreadyMember;
                      return (
                        <div key={result.userId} className="search-row">
                          <div className="participant-info">
                            <span
                              className="avatar small"
                              style={{ background: result.color }}
                            >
                              {result.name.slice(0, 1).toUpperCase()}
                            </span>
                            <div>
                              <p>{result.name}</p>
                              <p className="participant-meta">
                                {result.online ? 'Online' : 'Offline'}
                              </p>
                            </div>
                          </div>
                          <button
                            className="link-button"
                            disabled={!canAdd}
                            onClick={() => handleAddUser(result.userId)}
                          >
                            {alreadyMember ? 'Added' : 'Invite'}
                          </button>
                        </div>
                      );
                    })}
                    {searchQuery && searchResults.length === 0 ? (
                      <p className="empty-state">No users found.</p>
                    ) : null}
                  </div>
                </div>
              </aside>
            </section>
          </>
        ) : (
          <EmptyState />
        )}
      </main>

      {error ? (
        <div className="toast" onClick={() => setError('')}>
          {error}
        </div>
      ) : null}
    </div>
  );
}

function AuthScreen({ onSubmit }) {
  const [name, setName] = useState('');
  const [color, setColor] = useState(randomColor());

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!name.trim()) return;
    onSubmit({ name: name.trim(), color });
  };

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <h1>Pulse Chat</h1>
        <p>Pick a display name to jump into live channels.</p>
        <form onSubmit={handleSubmit}>
          <label>
            Display name
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Avery Mason"
              minLength={2}
              maxLength={32}
              required
            />
          </label>
          <label>
            Avatar color
            <input
              type="color"
              value={color}
              onChange={(event) => setColor(event.target.value)}
            />
          </label>
          <button className="primary-button" type="submit">
            Enter Chat
          </button>
        </form>
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="empty-state">
      <h2>Choose a channel to start talking.</h2>
      <p>Create a new one or join from the sidebar.</p>
    </div>
  );
}
