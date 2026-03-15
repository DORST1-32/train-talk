# Train Talk

전철·버스에서 주변 사람들과 익명으로 채팅할 수 있는 웹 서비스입니다. 접속 후 「앱 소개」에서 만든 이유와 사용 방법을 볼 수 있습니다.

## 실행 방법

1. **Python 설치**  
   [python.org](https://www.python.org/downloads/)에서 Python 3.8 이상을 설치합니다.

2. **패키지 설치**  
   이 폴더에서 터미널(또는 명령 프롬프트)을 열고:
   ```bash
   pip install -r requirements.txt
   ```

3. **서버 실행**  
   ```bash
   python trainchat.py
   ```
   또는:
   ```bash
   uvicorn trainchat:app --host 0.0.0.0 --port 8000
   ```

4. **브라우저에서 접속**  
   주소창에 `http://localhost:8000` 을 입력합니다.  
   위치 권한을 허용하면 같은 구역에 있는 사용자와 채팅할 수 있습니다.

## 사용 시 주의

- **로컬 테스트**: 같은 PC에서 여러 탭으로 열면 같은 위치로 인식되어 한 방에서 대화할 수 있습니다.
- **실제 사용**: 서버를 인터넷에 배포한 뒤, 휴대폰 등에서 해당 주소로 접속해 사용합니다. 무료 배포 방법은 **DEPLOY.md**를 참고하세요.

## 욕설·비속어 차단

로그인 없이 익명을 유지한 채로, 욕설·음담패설 등 부적절한 메시지만 서버에서 차단합니다. 해당 메시지는 전송되지 않고, 보낸 사람에게만 "부적절한 내용이 포함되어 전송되지 않았습니다" 안내가 뜹니다.  
차단할 단어를 더 넣으려면 프로젝트 폴더에 `banned_words.txt`를 만들고 한 줄에 하나씩 추가한 뒤 서버를 다시 실행하세요. (자세한 설명은 파일 안 주석 참고.)

## 파일 구성

- `index.html` - 채팅 화면 (프론트엔드)
- `style.css` - 스타일
- `app.js` - 위치 요청, WebSocket 연결, 메시지 송수신
- `trainchat.py` - 서버 (방 배정, 실시간 채팅, 부적절한 표현 차단)
- `banned_words.txt` - 차단 단어 추가 목록 (선택, 없으면 기본 목록만 사용)
- `requirements.txt` - Python 패키지 목록
- `Procfile`, `runtime.txt` - 무료 호스팅(Render, Railway 등) 배포용
- `DEPLOY.md` - 무료 배포 가이드
