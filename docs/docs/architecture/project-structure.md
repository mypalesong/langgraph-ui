---
sidebar_position: 2
---

# 프로젝트 구조

LangGraph 트레이싱 프로젝트의 권장 디렉토리 구조입니다.

## 전체 구조

```
langgraph-tracing-project/
├── backend/                    # FastAPI 백엔드
│   ├── src/
│   │   ├── __init__.py
│   │   ├── main.py            # FastAPI 앱 진입점
│   │   ├── config.py          # 설정 관리
│   │   ├── graph/
│   │   │   ├── __init__.py
│   │   │   ├── state.py       # 상태 타입 정의
│   │   │   ├── nodes.py       # 노드 함수들
│   │   │   └── builder.py     # 그래프 빌더
│   │   ├── tracing/
│   │   │   ├── __init__.py
│   │   │   ├── handlers.py    # 콜백 핸들러
│   │   │   ├── formatter.py   # 이벤트 포맷터
│   │   │   └── store.py       # 트레이스 저장소
│   │   ├── api/
│   │   │   ├── __init__.py
│   │   │   ├── routes.py      # REST 라우트
│   │   │   ├── websocket.py   # WebSocket 핸들러
│   │   │   └── sse.py         # SSE 핸들러
│   │   └── utils/
│   │       ├── __init__.py
│   │       └── helpers.py
│   ├── tests/
│   │   ├── test_graph.py
│   │   ├── test_tracing.py
│   │   └── test_api.py
│   ├── requirements.txt
│   ├── pyproject.toml
│   └── Dockerfile
│
├── frontend/                   # React 프론트엔드
│   ├── src/
│   │   ├── components/
│   │   │   ├── GraphFlow/
│   │   │   │   ├── GraphFlow.tsx
│   │   │   │   ├── GraphFlow.css
│   │   │   │   └── index.ts
│   │   │   ├── TokenStream/
│   │   │   ├── StatePanel/
│   │   │   ├── EventLog/
│   │   │   └── common/
│   │   │       ├── Button.tsx
│   │   │       └── Card.tsx
│   │   ├── hooks/
│   │   │   ├── useWebSocket.ts
│   │   │   ├── useSSE.ts
│   │   │   └── useAgentState.ts
│   │   ├── types/
│   │   │   ├── agent.ts
│   │   │   └── events.ts
│   │   ├── utils/
│   │   │   ├── formatters.ts
│   │   │   └── constants.ts
│   │   ├── App.tsx
│   │   ├── App.css
│   │   └── index.tsx
│   ├── public/
│   ├── package.json
│   ├── tsconfig.json
│   └── Dockerfile
│
├── docker-compose.yml          # 컨테이너 오케스트레이션
├── .env.example                # 환경 변수 템플릿
├── .gitignore
└── README.md
```

## 백엔드 상세

### src/main.py

```python
"""FastAPI 애플리케이션 진입점"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from src.config import settings
from src.api.routes import router as api_router
from src.api.websocket import router as ws_router

app = FastAPI(
    title="LangGraph Tracing API",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix="/api")
app.include_router(ws_router)

@app.get("/health")
async def health_check():
    return {"status": "healthy"}
```

### src/config.py

```python
"""설정 관리"""
from pydantic_settings import BaseSettings
from typing import List

class Settings(BaseSettings):
    # API
    API_HOST: str = "0.0.0.0"
    API_PORT: int = 8000

    # CORS
    CORS_ORIGINS: List[str] = ["http://localhost:3000"]

    # LLM
    OPENAI_API_KEY: str = ""

    # Tracing
    LANGCHAIN_TRACING_V2: bool = False
    LANGCHAIN_API_KEY: str = ""
    LANGCHAIN_PROJECT: str = "default"

    class Config:
        env_file = ".env"

settings = Settings()
```

### src/graph/state.py

```python
"""그래프 상태 정의"""
from typing import TypedDict, Annotated, List
from langgraph.graph.message import add_messages

class AgentState(TypedDict):
    """에이전트 상태 스키마"""
    messages: Annotated[List, add_messages]
    current_node: str
    context: dict
    results: List[dict]
```

### src/graph/nodes.py

```python
"""노드 함수 정의"""
from langchain_core.messages import AIMessage
from langchain_openai import ChatOpenAI
from langchain_core.callbacks.manager import adispatch_custom_event

from src.graph.state import AgentState

llm = ChatOpenAI(model="gpt-4o-mini", streaming=True)

async def research_node(state: AgentState) -> AgentState:
    """리서치 수행 노드"""
    await adispatch_custom_event(
        "progress",
        {"step": "research", "status": "started"}
    )

    # 리서치 로직
    results = await perform_research(state["messages"])

    await adispatch_custom_event(
        "progress",
        {"step": "research", "status": "completed", "count": len(results)}
    )

    return {
        **state,
        "current_node": "research",
        "results": results
    }

async def analyze_node(state: AgentState) -> AgentState:
    """분석 수행 노드"""
    response = await llm.ainvoke(state["messages"])

    return {
        **state,
        "current_node": "analyze",
        "messages": [response]
    }
```

### src/graph/builder.py

```python
"""그래프 빌더"""
from langgraph.graph import StateGraph, START, END

from src.graph.state import AgentState
from src.graph.nodes import research_node, analyze_node

def build_graph():
    """에이전트 그래프 생성"""
    graph = StateGraph(AgentState)

    # 노드 추가
    graph.add_node("research", research_node)
    graph.add_node("analyze", analyze_node)

    # 엣지 정의
    graph.add_edge(START, "research")
    graph.add_edge("research", "analyze")
    graph.add_edge("analyze", END)

    return graph.compile()

# 싱글톤 그래프 인스턴스
agent_graph = build_graph()
```

### src/tracing/formatter.py

```python
"""이벤트 포맷터"""
from datetime import datetime
from typing import Dict, Any

def format_event(event: Dict[str, Any]) -> Dict[str, Any]:
    """LangGraph 이벤트를 클라이언트 형식으로 변환"""
    event_type = event.get("event", "")
    metadata = event.get("metadata", {})

    result = {
        "timestamp": datetime.now().isoformat(),
        "type": "unknown"
    }

    is_node = metadata.get("langgraph_node", False)

    if event_type == "on_chain_start" and is_node:
        result["type"] = "node_start"
        result["node"] = event.get("name")

    elif event_type == "on_chain_end" and is_node:
        result["type"] = "node_end"
        result["node"] = event.get("name")

    elif event_type == "on_chat_model_stream":
        chunk = event.get("data", {}).get("chunk")
        if chunk and hasattr(chunk, "content") and chunk.content:
            result["type"] = "token"
            result["token"] = chunk.content

    elif event_type == "on_custom_event":
        result["type"] = "custom"
        result["name"] = event.get("name")
        result["data"] = event.get("data")

    return result
```

### src/api/websocket.py

```python
"""WebSocket 핸들러"""
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from src.graph.builder import agent_graph
from src.tracing.formatter import format_event

router = APIRouter()

@router.websocket("/ws/agent")
async def agent_websocket(websocket: WebSocket):
    await websocket.accept()

    try:
        while True:
            data = await websocket.receive_json()

            if data.get("action") == "start":
                input_data = data.get("input", {})

                await websocket.send_json({"type": "started"})

                async for event in agent_graph.astream_events(
                    input_data,
                    version="v2"
                ):
                    formatted = format_event(event)
                    if formatted["type"] != "unknown":
                        await websocket.send_json(formatted)

                await websocket.send_json({"type": "completed"})

    except WebSocketDisconnect:
        pass
    except Exception as e:
        await websocket.send_json({
            "type": "error",
            "message": str(e)
        })
```

## 프론트엔드 상세

### src/types/agent.ts

```typescript
export interface AgentEvent {
  type: EventType;
  timestamp: string;
  node?: string;
  token?: string;
  state?: Record<string, unknown>;
  name?: string;
  data?: unknown;
  message?: string;
}

export type EventType =
  | 'started'
  | 'node_start'
  | 'node_end'
  | 'token'
  | 'state_update'
  | 'custom'
  | 'completed'
  | 'error';

export interface AgentState {
  messages: Array<{role: string; content: string}>;
  current_node: string;
  results: unknown[];
}
```

### src/hooks/useAgentState.ts

```typescript
import { useState, useCallback } from 'react';
import { useWebSocket } from './useWebSocket';
import type { AgentEvent } from '../types/agent';

export function useAgentState() {
  const [nodes] = useState(['research', 'analyze']);
  const ws = useWebSocket('ws://localhost:8000/ws/agent');

  const startAgent = useCallback((query: string) => {
    ws.startAgent({
      messages: [{ role: 'user', content: query }],
      current_node: '',
      context: {},
      results: []
    });
  }, [ws]);

  return {
    ...ws,
    nodes,
    startAgent,
  };
}
```

## Docker 설정

### docker-compose.yml

```yaml
version: '3.8'

services:
  backend:
    build:
      context: ./backend
      dockerfile: Dockerfile
    ports:
      - "8000:8000"
    environment:
      - OPENAI_API_KEY=${OPENAI_API_KEY}
    volumes:
      - ./backend:/app

  frontend:
    build:
      context: ./frontend
      dockerfile: Dockerfile
    ports:
      - "3000:3000"
    depends_on:
      - backend
    environment:
      - REACT_APP_API_URL=http://localhost:8000
```

### backend/Dockerfile

```dockerfile
FROM python:3.11-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

CMD ["uvicorn", "src.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

### frontend/Dockerfile

```dockerfile
FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

CMD ["npm", "start"]
```

## 다음 단계

- [전체 예제](/docs/examples/full-stack) - 완전한 구현 예제
