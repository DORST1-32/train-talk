(function () {
  var viewRoomList = document.getElementById('viewRoomList');
  var viewAbout = document.getElementById('viewAbout');
  var viewChat = document.getElementById('viewChat');
  var roomListEl = document.getElementById('roomList');
  var roomListTitle = document.getElementById('roomListTitle');
  var joinForm = document.getElementById('joinForm');
  var nicknameInput = document.getElementById('nicknameInput');
  var joinBtn = document.getElementById('joinBtn');
  var messageList = document.getElementById('messageList');
  var messageInput = document.getElementById('messageInput');
  var sendBtn = document.getElementById('sendBtn');
  var statusEl = document.getElementById('status');
  var statusChatEl = document.getElementById('statusChat');
  var userCountEl = document.getElementById('userCount');
  var nicknameChangeBtn = document.getElementById('nicknameChangeBtn');
  var aboutBtn = document.getElementById('aboutBtn');
  var aboutBackBtn = document.getElementById('aboutBackBtn');
  var mainEl = document.querySelector('#viewChat .main');

  var currentPosition = null;
  var ws = null;
  var myNickname = '나';
  var selectedRoomId = null;

  function getWsUrl() {
    if (location.host) {
      return (location.protocol === 'https:' ? 'wss:' : 'ws:') + '//' + location.host + '/ws';
    }
    return 'ws://localhost:8000/ws';
  }

  function setStatus(text, className) {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.className = 'status' + (className ? ' ' + className : '');
  }

  function showView(view) {
    if (viewRoomList) viewRoomList.classList.add('hidden');
    if (viewAbout) viewAbout.classList.add('hidden');
    if (viewChat) viewChat.classList.add('hidden');
    if (view === 'roomList' && viewRoomList) viewRoomList.classList.remove('hidden');
    else if (view === 'about' && viewAbout) viewAbout.classList.remove('hidden');
    else if (view === 'chat' && viewChat) viewChat.classList.remove('hidden');
  }

  function addMessage(text, isOwn, senderLabel) {
    if (!messageList) return;
    var li = document.createElement('li');
    li.className = isOwn ? 'own' : 'other';
    var sender = document.createElement('div');
    sender.className = 'sender';
    sender.textContent = senderLabel || (isOwn ? '나' : '익명');
    li.appendChild(sender);
    var body = document.createElement('div');
    body.textContent = text;
    li.appendChild(body);
    messageList.appendChild(li);
    if (mainEl) mainEl.scrollTop = mainEl.scrollHeight;
  }

  function sendMessage() {
    var text = (messageInput.value || '').trim();
    if (!text) return;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ text: text }));
      addMessage(text, true, myNickname);
    } else {
      addMessage(text, true, myNickname);
    }
    messageInput.value = '';
  }

  function setConnected(connected) {
    sendBtn.disabled = !connected;
  }

  function renderRoomList(rooms) {
    if (!roomListEl) return;
    roomListEl.innerHTML = '';
    if (!rooms || rooms.length === 0) {
      if (roomListTitle) roomListTitle.textContent = '채팅방 목록을 불러오지 못했습니다.';
      var retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'room-btn';
      retry.textContent = '다시 불러오기';
      retry.addEventListener('click', function () {
        if (roomListTitle) roomListTitle.textContent = '주변 채팅방';
        setStatus('다시 불러오는 중...', '');
        if (ws && ws.readyState === WebSocket.OPEN && currentPosition) {
          ws.send(JSON.stringify({ lat: currentPosition.lat, lng: currentPosition.lng }));
        }
      });
      roomListEl.appendChild(retry);
      return;
    }
    if (roomListTitle) roomListTitle.textContent = '주변 채팅방 (아래에서 방을 골라 입장하세요)';
    rooms.forEach(function (r) {
      var li = document.createElement('li');
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'room-btn' + (r.currentCount >= r.maxCount ? ' full' : '');
      btn.textContent = '채팅방 ' + r.roomNumber + ' (' + r.currentCount + '/' + r.maxCount + ')' + (r.currentCount >= r.maxCount ? ' 만석' : '');
      btn.dataset.roomId = r.roomId;
      btn.dataset.roomNumber = r.roomNumber;
      btn.disabled = r.currentCount >= r.maxCount;
      btn.addEventListener('click', function () {
        selectedRoomId = btn.dataset.roomId;
        joinForm.classList.add('visible');
        nicknameInput.value = myNickname !== '나' ? myNickname : '';
        nicknameInput.focus();
      });
      li.appendChild(btn);
      roomListEl.appendChild(li);
    });
  }

  function connectWebSocket() {
    var pos = currentPosition;
    if (!pos) return;
    setStatus('채팅방 목록 불러오는 중...', '');
    if (roomListTitle) roomListTitle.textContent = '채팅방 목록 불러오는 중...';
    roomListEl.innerHTML = '';
    joinForm.classList.remove('visible');
    var url = getWsUrl();
    var socket = new WebSocket(url);
    socket.onopen = function () {
      socket.send(JSON.stringify({ lat: pos.lat, lng: pos.lng }));
    };
    socket.onmessage = function (ev) {
      try {
        var data = JSON.parse(ev.data);
        if (data.type === 'roomList') {
          setStatus('위치 연결됨', 'ready');
          renderRoomList(data.rooms || []);
          joinForm.classList.remove('visible');
          selectedRoomId = null;
        } else if (data.type === 'error') {
          var errMsg = data.message || '오류 발생';
          setStatus(errMsg, 'error');
          if (statusChatEl && viewChat && !viewChat.classList.contains('hidden')) {
            statusChatEl.textContent = errMsg;
            statusChatEl.className = 'status error';
            window.clearTimeout(window._chatErrorTimeout);
            window._chatErrorTimeout = window.setTimeout(function () {
              if (statusChatEl) {
                statusChatEl.textContent = '연결됨';
                statusChatEl.className = 'status status-ready';
              }
            }, 4000);
          }
        } else if (data.type === 'joined') {
          myNickname = data.nickname || '나';
          userCountEl.textContent = data.userCount >= 0 ? '채팅방 ' + data.userCount + '명' : '';
          showView('chat');
          setConnected(true);
        } else if (data.type === 'userCount') {
          userCountEl.textContent = data.userCount >= 0 ? '채팅방 ' + data.userCount + '명' : '';
        } else if (data.type === 'message') {
          addMessage(data.text, false, data.nickname || '익명');
        } else if (data.type === 'nicknameUpdated') {
          myNickname = data.nickname || myNickname;
        }
      } catch (e) {}
    };
    socket.onclose = function () {
      setStatus('연결 끊김. 새로고침 해 주세요.', 'error');
      setConnected(false);
    };
    socket.onerror = function () {
      setStatus('서버에 연결할 수 없습니다.', 'error');
      setConnected(false);
    };
    ws = socket;
  }

  joinBtn.addEventListener('click', function () {
    var nickname = (nicknameInput.value || '').trim() || '익명';
    if (nickname.length > 20) nickname = nickname.slice(0, 20);
    if (!selectedRoomId || !ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ type: 'joinRoom', roomId: selectedRoomId, nickname: nickname }));
  });
  nicknameInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') joinBtn.click();
  });

  if (aboutBtn) {
    aboutBtn.addEventListener('click', function () {
      showView('about');
    });
  }
  if (aboutBackBtn) {
    aboutBackBtn.addEventListener('click', function () {
      showView('roomList');
    });
  }

  if (nicknameChangeBtn) {
    nicknameChangeBtn.addEventListener('click', function () {
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      var newName = window.prompt('새 닉네임을 입력하세요 (최대 20자)', myNickname);
      if (newName == null) return;
      newName = newName.trim();
      if (newName.length > 20) newName = newName.slice(0, 20);
      if (!newName) newName = '익명';
      ws.send(JSON.stringify({ type: 'setNickname', nickname: newName }));
    });
  }

  sendBtn.disabled = true;
  sendBtn.addEventListener('click', sendMessage);
  messageInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') sendMessage();
  });

  function initLocation() {
    if (!navigator.geolocation) {
      setStatus('이 브라우저는 위치를 지원하지 않습니다.', 'error');
      return;
    }
    setStatus('위치 확인 중...', '');
    navigator.geolocation.getCurrentPosition(
      function (pos) {
        currentPosition = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setStatus('위치 연결됨', 'ready');
        connectWebSocket();
      },
      function (err) {
        var msg = '위치를 사용할 수 없습니다.';
        if (err.code === 1) msg = '위치 권한이 거부되었습니다.';
        else if (err.code === 2) msg = '위치를 찾을 수 없습니다.';
        else if (err.code === 3) msg = '위치 요청 시간이 초과되었습니다.';
        setStatus(msg, 'error');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }

  initLocation();

  window.chatApp = {
    setStatus: setStatus,
    setUserCount: function (n) {
      if (userCountEl) userCountEl.textContent = n >= 0 ? '채팅방 ' + n + '명' : '';
    },
    addMessage: addMessage,
    sendMessage: sendMessage,
    getPosition: function () { return currentPosition; }
  };
})();
