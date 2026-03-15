# Train Talk 무료 배포 가이드

지금 앱은 **데이터베이스 없이** 메모리만 사용합니다. 채팅방·메시지는 서버 메모리에만 있고, 서버를 끄면 사라집니다. 그래서 **별도 DB 설정 없이** 서버만 무료 호스팅에 올리면 됩니다.

아래 두 서비스 중 하나를 쓰면 **무료**로 배포할 수 있습니다.

---

## 1. Render (추천)

1. [render.com](https://render.com) 가입 후 로그인.
2. **New +** → **Web Service** 선택.
3. GitHub 저장소를 연결하거나, **Build and deploy from a repository**에서 이 프로젝트가 있는 저장소 선택.
4. 설정:
   - **Name**: `train-talk` (원하는 이름)
   - **Runtime**: `Python 3`
   - **Build Command**: `pip install -r requirements.txt`
   - **Start Command**: `uvicorn trainchat:app --host 0.0.0.0 --port $PORT`
   - **Instance Type**: `Free` 선택
5. **Create Web Service** 클릭.
6. 배포가 끝나면 `https://train-talk-xxxx.onrender.com` 같은 주소가 생깁니다. 이 주소로 접속하면 됩니다.

**참고**: Render 무료 플랜은 15분 동안 요청이 없으면 슬립(sleep)에 들어갑니다. 처음 접속 시 깨우는 데 30초~1분 걸릴 수 있습니다.

---

## 2. Railway

1. [railway.app](https://railway.app) 가입 후 로그인.
2. **New Project** → **Deploy from GitHub repo**에서 이 프로젝트 저장소 선택.
3. 프로젝트가 올라오면 **Variables**에서 `PORT`는 Railway가 자동으로 넣어 줍니다. 별도 설정 없이 둡니다.
4. **Settings** → **Deploy**에서 **Start Command**를 다음으로 설정 (이미 Procfile이 있으면 자동 인식됨):
   ```bash
   uvicorn trainchat:app --host 0.0.0.0 --port $PORT
   ```
5. **Generate Domain**으로 공개 URL을 만듭니다. `https://xxxx.up.railway.app` 형태로 나옵니다.

**참고**: Railway는 무료 크레딧을 쓰는 방식입니다. 소규모 트래픽이면 무료 범위 안에서 사용 가능합니다.

---

## 배포 전 체크

- 프로젝트를 **GitHub** 등에 올려 두어야 Render/Railway에서 저장소를 연결할 수 있습니다.
- `trainchat.py`, `index.html`, `style.css`, `app.js`, `requirements.txt`, `banned_words.txt`, `Procfile`, `runtime.txt` 가 모두 저장소에 포함되어 있어야 합니다.

---

## 나중에 데이터베이스를 쓰고 싶을 때

채팅 기록을 남기거나, 회원/신고 기능을 넣고 싶다면 그때 **무료 DB**를 붙이면 됩니다.

- **Supabase** (PostgreSQL, 무료 티어)
- **MongoDB Atlas** (MongoDB, 무료 티어)
- **PlanetScale** (MySQL 호환, 무료 티어)

지금 구조는 DB 없이도 배포·사용 가능합니다.
