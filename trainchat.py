"""
위치 기반 익명 채팅 - 백엔드 서버
- 같은 구역을 여러 소규모 방(기본 5명)으로 나누어 시끄러움 방지
- 입장 시 닉네임 입력
- 욕설·비속어 등 부적절한 메시지는 전송 차단 (익명 유지, 로그인/신고 없음)
"""
import json
import asyncio
import unicodedata
from pathlib import Path
from typing import Dict, List, Optional, Set
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse
import os

# 위치 → 구역(area) 코드
GRID_SCALE = 10000

# ---- 부적절한 표현 차단 (banned_words.txt 에서 로드, 없으면 기본 목록 사용) ----
BANNED_WORDS_FILE = Path(__file__).resolve().parent / "banned_words.txt"
# 기본 차단 목록 (욕설·비속어 등, 추가는 banned_words.txt 에 한 줄씩)
_DEFAULT_BANNED: Set[str] = {
    "시발", "씨발", "ㅅㅂ", "ㅆㅂ", "지랄", "ㅈㄹ", "개새", "ㄱㅅ", "병신", "ㅂㅅ",
    "좆", "닥쳐", "꺼져", "죽어", "뒤져", "니엄", "니앰", "니엄마", "니앰마",
}

def _load_banned_words() -> Set[str]:
    out: Set[str] = set()
    for w in _DEFAULT_BANNED:
        out.add(_normalize_for_filter(w))
    if BANNED_WORDS_FILE.is_file():
        try:
            with open(BANNED_WORDS_FILE, "r", encoding="utf-8") as f:
                for line in f:
                    w = line.strip()
                    if w and not w.startswith("#"):
                        out.add(_normalize_for_filter(w))
        except Exception:
            pass
    return out

def _normalize_for_filter(s: str) -> str:
    """공백 제거, 유니코드 정규화 (우회 방지용)."""
    s = unicodedata.normalize("NFC", s.strip().lower())
    return "".join(s.split())

_banned_set: Set[str] = _load_banned_words()

def contains_bad_words(text: str) -> bool:
    """메시지에 차단 단어가 포함되어 있으면 True."""
    if not text.strip():
        return False
    normalized = _normalize_for_filter(text)
    return any(b in normalized for b in _banned_set)

# 방당 최대 인원 (5명 또는 10명 단위)
ROOM_MAX_SIZE = 5


def lat_lng_to_area_id(lat: float, lng: float) -> str:
    """위도/경도 → 구역 ID (같은 구역이면 같은 ID)"""
    if lat is None or lng is None:
        return "unknown"
    y = int(lat * GRID_SCALE)
    x = int(lng * GRID_SCALE)
    return f"{y}_{x}"


app = FastAPI(title="Train Talk")

# area_id -> [ Room, ... ], Room = { "id": str, "index": int, "members": [ {"ws", "nickname"}, ... ], "max": int }
areas: Dict[str, List[dict]] = {}
_areas_lock = asyncio.Lock()


def _get_or_create_rooms(area_id: str) -> List[dict]:
    """해당 구역의 방 목록 반환. 빈 자리가 있는 방이 하나도 없으면 새 방 추가."""
    if area_id not in areas:
        areas[area_id] = [{"id": f"{area_id}_0", "index": 0, "members": [], "max": ROOM_MAX_SIZE}]
    room_list = areas[area_id]
    # 전부 만석이면 새 방 추가
    if all(len(r["members"]) >= r["max"] for r in room_list):
        idx = len(room_list)
        room_list.append({
            "id": f"{area_id}_{idx}",
            "index": idx,
            "members": [],
            "max": ROOM_MAX_SIZE,
        })
    return room_list


async def _broadcast_room_members(members: List[dict], payload: dict, exclude_ws: Optional[WebSocket] = None):
    msg = json.dumps(payload, ensure_ascii=False)
    for m in members:
        ws = m["ws"]
        if exclude_ws is not None and ws is exclude_ws:
            continue
        try:
            await ws.send_text(msg)
        except Exception:
            pass


# 정적 파일 서빙
FRONTEND_DIR = os.path.dirname(os.path.abspath(__file__))
if os.path.isfile(os.path.join(FRONTEND_DIR, "index.html")):
    @app.get("/")
    def index():
        return FileResponse(os.path.join(FRONTEND_DIR, "index.html"))

    @app.get("/style.css")
    def style():
        return FileResponse(os.path.join(FRONTEND_DIR, "style.css"))

    @app.get("/app.js")
    def script():
        return FileResponse(os.path.join(FRONTEND_DIR, "app.js"))


@app.get("/api/health")
def health():
    return {"status": "ok", "message": "서버 동작 중"}


@app.websocket("/ws")
async def websocket_chat(ws: WebSocket):
    await ws.accept()
    area_id = None
    current_room = None
    my_member_ref = None

    try:
        while True:
            raw = await ws.receive_text()
            try:
                data = json.loads(raw)
            except json.JSONDecodeError:
                continue

            # 1) 위치 전송 → 주변 채팅방 목록 반환 (최소 1개 방은 항상 있음)
            if "lat" in data and "lng" in data and current_room is None:
                try:
                    lat_val = float(data["lat"])
                    lng_val = float(data["lng"])
                except (TypeError, ValueError):
                    lat_val, lng_val = None, None
                area_id = lat_lng_to_area_id(lat_val, lng_val)
                async with _areas_lock:
                    room_list = _get_or_create_rooms(area_id)
                    out = [
                        {
                            "roomId": r["id"],
                            "roomNumber": r["index"] + 1,
                            "currentCount": len(r["members"]),
                            "maxCount": r["max"],
                        }
                        for r in room_list
                    ]
                await ws.send_text(
                    json.dumps({"type": "roomList", "rooms": out}, ensure_ascii=False)
                )
                continue

            # 2) 방 선택 + 닉네임으로 입장
            if data.get("type") == "joinRoom" and current_room is None and area_id:
                room_id = data.get("roomId") if isinstance(data.get("roomId"), str) else None
                nickname = (data.get("nickname") or "").strip() or "익명"
                if len(nickname) > 20:
                    nickname = nickname[:20]
                async with _areas_lock:
                    room_list = areas.get(area_id, [])
                    room = next((r for r in room_list if r["id"] == room_id), None)
                    if not room:
                        await ws.send_text(
                            json.dumps({"type": "error", "message": "방을 찾을 수 없습니다."}, ensure_ascii=False)
                        )
                        continue
                    if len(room["members"]) >= room["max"]:
                        await ws.send_text(
                            json.dumps({"type": "error", "message": "방이 가득 찼습니다."}, ensure_ascii=False)
                        )
                        continue
                    room["members"].append({"ws": ws, "nickname": nickname})
                    current_room = room
                    my_member_ref = room["members"][-1]
                    count = len(room["members"])
                await ws.send_text(
                    json.dumps(
                        {"type": "joined", "nickname": nickname, "userCount": count},
                        ensure_ascii=False,
                    )
                )
                await _broadcast_room_members(
                    current_room["members"],
                    {"type": "userCount", "userCount": count},
                    exclude_ws=ws,
                )
                continue

            if current_room is None:
                continue

            # 3) 닉네임 변경
            if data.get("type") == "setNickname" and current_room and my_member_ref:
                new_nick = (data.get("nickname") or "").strip() or "익명"
                if len(new_nick) > 20:
                    new_nick = new_nick[:20]
                my_member_ref["nickname"] = new_nick
                await ws.send_text(
                    json.dumps({"type": "nicknameUpdated", "nickname": new_nick}, ensure_ascii=False)
                )
                continue

            # 4) 채팅 메시지 (부적절한 표현 포함 시 전송 차단)
            text = (data.get("text") or "").strip()
            if not text:
                continue
            if len(text) > 500:
                text = text[:500]
            if contains_bad_words(text):
                await ws.send_text(
                    json.dumps(
                        {"type": "error", "message": "부적절한 내용이 포함되어 전송되지 않았습니다."},
                        ensure_ascii=False,
                    )
                )
                continue
            nickname = my_member_ref.get("nickname", "익명") if my_member_ref else "익명"
            payload = {"type": "message", "nickname": nickname, "text": text}
            await _broadcast_room_members(current_room["members"], payload, exclude_ws=ws)

    except WebSocketDisconnect:
        pass
    finally:
        if current_room is not None and my_member_ref is not None:
            async with _areas_lock:
                current_room["members"] = [m for m in current_room["members"] if m["ws"] is not ws]
                count = len(current_room["members"])
                asyncio.create_task(
                    _broadcast_room_members(
                        current_room["members"],
                        {"type": "userCount", "userCount": count},
                    )
                )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
