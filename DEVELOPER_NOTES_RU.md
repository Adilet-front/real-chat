# Заметки для разработчиков

Это приложение — чат в реальном времени с приватными каналами и приглашениями. Бэкенд хранит данные в памяти и может быть заменен на базу данных.

## Что нужно знать каждому разработчику

- Каналы приватные; их видят только участники.
- Приглашение выполняется через `channel:add` и сразу добавляет пользователя в участники.
- Сервер проверяет членство для `channel:join` и `message:send`.
- Пользователь определяется `{ userId, name, color }`, данные хранятся в sessionStorage на вкладку.
- Онлайн-статус привязан к сокету и влияет на список участников.

## Ключевые поведения

- Владелец канала может удалить участника через `channel:kick`.
- Сообщения хранятся в памяти (последние 100 на канал).
- Список участников показывает только онлайн-пользователей.

## Где искать код

- Обработчики событий Socket.IO: `server/src/index.js`
- In-memory хранилище и модели: `server/src/store.js`
- Состояние и UI клиента: `client/src/App.jsx`
- Настройка сокета клиента: `client/src/socket.js`

## Переменные окружения

- `CLIENT_ORIGIN`: CORS origin для сервера (по умолчанию `http://localhost:5173`)
- `VITE_SERVER_URL`: адрес Socket.IO сервера (по умолчанию `http://localhost:3001`)

UI → state → socket → сервер → store

UI (React компоненты)

App.jsx рисует экраны: авторизация, список каналов, чат, участники.
Обработчики UI (кнопки/формы) вызывают функции: handleCreateChannel, handleSendMessage, handleAddUser.
State (React useState/useMemo)

Хранит user, channels, channelStates, activeChannelId, searchResults.
Дает UI данные и решает, что показывать.
Обновляется от событий сокета (channels:list, message:new, participants:update).
Socket (клиент)

socket.js создает один Socket.IO клиент.
В App.jsx подписки на события: channel:state, message:new, user:searchResults.
Отправка: socket.emit('message:send', ...), socket.emit('channel:add', ...).
Сервер (Socket.IO + Express)

index.js принимает события от клиента и валидирует.
Проверяет членство, права владельца, длину текстов.
Генерирует ответы и рассылает события по комнатам.
Store (in-memory)

store.js держит данные в Map и Set.
Функции: createChannel, addMember, addMessage, listChannelsForUser.
Пока без БД; всё в памяти.
