---
sidebar_position: 3
---

# SSE (Server-Sent Events) 구현

Server-Sent Events를 사용한 단방향 실시간 스트리밍 구현입니다.

## SSE 개요

SSE는 **서버에서 클라이언트로의 단방향 스트리밍**을 위한 표준 HTTP 기반 프로토콜입니다.

```
┌─────────────┐         HTTP/1.1 200 OK          ┌─────────────┐
│   Client    │ ◀──── Content-Type: text/event-stream ──── │   Server    │
│   (React)   │                                   │  (FastAPI)  │
│             │ ◀──────── data: {...}\n\n ─────── │             │
│             │ ◀──────── data: {...}\n\n ─────── │             │
│             │ ◀──────── data: {...}\n\n ─────── │             │
└─────────────┘                                   └─────────────┘
```

## 백엔드 구현 (FastAPI)

### SSE 엔드포인트

```python
# backend/main.py
from fastapi import FastAPI, Request
from fastapi.responses import StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import AsyncGenerator
from datetime import datetime
import json
import asyncio

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class AgentRequest(BaseModel):
    query: str
    options: dict = {}


async def format_sse(data: dict) -> str:
    """SSE 형식으로 데이터 포맷팅"""
    json_data = json.dumps(data, ensure_ascii=False)
    return f"data: {json_data}\n\n"


async def event_generator(
    input_data: dict,
    request: Request
) -> AsyncGenerator[str, None]:
    """이벤트 스트림 생성기"""

    # 시작 이벤트
    yield await format_sse({
        "type": "started",
        "timestamp": datetime.now().isoformat()
    })

    try:
        # astream_events로 이벤트 스트리밍
        async for event in agent_graph.astream_events(input_data, version="v2"):
            # 클라이언트 연결 확인
            if await request.is_disconnected():
                break

            formatted = format_event(event)
            if formatted["type"] != "unknown":
                yield await format_sse(formatted)

        # 완료 이벤트
        yield await format_sse({
            "type": "completed",
            "timestamp": datetime.now().isoformat()
        })

    except asyncio.CancelledError:
        yield await format_sse({
            "type": "cancelled",
            "timestamp": datetime.now().isoformat()
        })
    except Exception as e:
        yield await format_sse({
            "type": "error",
            "message": str(e),
            "timestamp": datetime.now().isoformat()
        })


@app.post("/api/agent/stream")
async def stream_agent(request: Request, body: AgentRequest):
    """에이전트 실행 SSE 스트리밍 엔드포인트"""

    input_data = {
        "messages": [body.query],
        "current_node": "",
        "research_results": [],
        "analysis": "",
        "report": ""
    }

    return StreamingResponse(
        event_generator(input_data, request),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no"  # nginx 버퍼링 비활성화
        }
    )


# 상태 확인 엔드포인트
@app.get("/api/health")
async def health_check():
    return {"status": "healthy"}
```

### 이벤트 포맷터

```python
# backend/formatters.py
from datetime import datetime

def format_event(event: dict) -> dict:
    """LangGraph 이벤트를 클라이언트 형식으로 변환"""
    event_type = event.get("event", "")

    result = {
        "timestamp": datetime.now().isoformat(),
        "raw_type": event_type,
        "type": "unknown"
    }

    metadata = event.get("metadata", {})
    is_node = metadata.get("langgraph_node", False)

    # 노드 이벤트
    if event_type == "on_chain_start" and is_node:
        result["type"] = "node_start"
        result["node"] = event.get("name", "unknown")

    elif event_type == "on_chain_end" and is_node:
        result["type"] = "node_end"
        result["node"] = event.get("name", "unknown")

    # LLM 토큰 스트리밍
    elif event_type == "on_chat_model_stream":
        chunk = event.get("data", {}).get("chunk")
        if chunk and hasattr(chunk, "content") and chunk.content:
            result["type"] = "token"
            result["token"] = chunk.content

    # 상태 업데이트
    elif event_type == "on_chain_stream":
        chunk = event.get("data", {}).get("chunk", {})
        if chunk and isinstance(chunk, dict):
            result["type"] = "state_update"
            result["state"] = chunk

    # 도구 이벤트
    elif event_type == "on_tool_start":
        result["type"] = "tool_start"
        result["tool"] = event.get("name", "unknown")

    elif event_type == "on_tool_end":
        result["type"] = "tool_end"
        result["tool"] = event.get("name", "unknown")
        result["output"] = str(event.get("data", {}).get("output", ""))[:200]

    # 커스텀 이벤트
    elif event_type == "on_custom_event":
        result["type"] = "custom"
        result["name"] = event.get("name", "")
        result["data"] = event.get("data", {})

    return result
```

## 프론트엔드 구현 (React)

### SSE 훅

```typescript
// frontend/src/hooks/useSSE.ts
import { useState, useCallback, useRef } from 'react';

interface AgentEvent {
  type: string;
  timestamp: string;
  node?: string;
  token?: string;
  state?: Record<string, unknown>;
  tool?: string;
  output?: string;
  name?: string;
  data?: unknown;
  message?: string;
}

interface UseSSEReturn {
  isStreaming: boolean;
  events: AgentEvent[];
  tokens: string[];
  currentNode: string | null;
  completedNodes: string[];
  error: string | null;
  startStream: (query: string) => Promise<void>;
  cancelStream: () => void;
}

export function useSSE(url: string): UseSSEReturn {
  const [isStreaming, setIsStreaming] = useState(false);
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [tokens, setTokens] = useState<string[]>([]);
  const [currentNode, setCurrentNode] = useState<string | null>(null);
  const [completedNodes, setCompletedNodes] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  const startStream = useCallback(async (query: string) => {
    // 기존 스트림 취소
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    // 상태 초기화
    setIsStreaming(true);
    setEvents([]);
    setTokens([]);
    setCurrentNode(null);
    setCompletedNodes([]);
    setError(null);

    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query }),
        signal: abortController.signal,
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('No response body');
      }

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();

        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        // SSE 이벤트 파싱
        const lines = buffer.split('\n\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const jsonStr = line.slice(6);
            try {
              const event: AgentEvent = JSON.parse(jsonStr);
              processEvent(event);
            } catch (e) {
              console.error('JSON parse error:', e);
            }
          }
        }
      }
    } catch (e) {
      if (e instanceof Error && e.name !== 'AbortError') {
        setError(e.message);
      }
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  }, [url]);

  const processEvent = (event: AgentEvent) => {
    setEvents(prev => [...prev, event]);

    switch (event.type) {
      case 'node_start':
        setCurrentNode(event.node || null);
        break;

      case 'node_end':
        if (event.node) {
          setCompletedNodes(prev => [...prev, event.node!]);
        }
        setCurrentNode(null);
        break;

      case 'token':
        if (event.token) {
          setTokens(prev => [...prev, event.token!]);
        }
        break;

      case 'error':
        setError(event.message || 'Unknown error');
        break;
    }
  };

  const cancelStream = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
  }, []);

  return {
    isStreaming,
    events,
    tokens,
    currentNode,
    completedNodes,
    error,
    startStream,
    cancelStream,
  };
}
```

### EventSource API 사용 (GET 요청)

GET 요청을 사용할 경우 `EventSource` API를 활용할 수 있습니다:

```typescript
// frontend/src/hooks/useEventSource.ts
import { useState, useCallback, useRef, useEffect } from 'react';

interface AgentEvent {
  type: string;
  [key: string]: unknown;
}

export function useEventSource() {
  const [isStreaming, setIsStreaming] = useState(false);
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const eventSourceRef = useRef<EventSource | null>(null);

  const startStream = useCallback((query: string) => {
    // 기존 연결 종료
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }

    setIsStreaming(true);
    setEvents([]);

    // 쿼리 파라미터로 전달 (GET 요청)
    const url = `/api/agent/stream?query=${encodeURIComponent(query)}`;
    const eventSource = new EventSource(url);

    eventSource.onmessage = (event) => {
      const data = JSON.parse(event.data);
      setEvents(prev => [...prev, data]);

      if (data.type === 'completed' || data.type === 'error') {
        eventSource.close();
        setIsStreaming(false);
      }
    };

    eventSource.onerror = () => {
      eventSource.close();
      setIsStreaming(false);
    };

    eventSourceRef.current = eventSource;
  }, []);

  const cancelStream = useCallback(() => {
    eventSourceRef.current?.close();
    setIsStreaming(false);
  }, []);

  // 컴포넌트 언마운트 시 정리
  useEffect(() => {
    return () => {
      eventSourceRef.current?.close();
    };
  }, []);

  return { isStreaming, events, startStream, cancelStream };
}
```

### 메인 컴포넌트

```typescript
// frontend/src/App.tsx
import React, { useState } from 'react';
import { useSSE } from './hooks/useSSE';
import { GraphFlow } from './components/GraphFlow';
import { TokenStream } from './components/TokenStream';
import { EventLog } from './components/EventLog';
import './App.css';

const API_URL = 'http://localhost:8000/api/agent/stream';
const NODES = ['research', 'analyze', 'report'];

function App() {
  const [query, setQuery] = useState('');
  const {
    isStreaming,
    events,
    tokens,
    currentNode,
    completedNodes,
    error,
    startStream,
    cancelStream,
  } = useSSE(API_URL);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      await startStream(query);
    }
  };

  return (
    <div className="app">
      <header>
        <h1>LangGraph Agent (SSE)</h1>
      </header>

      <main>
        <form onSubmit={handleSubmit} className="input-form">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Enter your query..."
            disabled={isStreaming}
          />
          {isStreaming ? (
            <button type="button" onClick={cancelStream}>
              Cancel
            </button>
          ) : (
            <button type="submit" disabled={!query.trim()}>
              Start
            </button>
          )}
        </form>

        {error && <div className="error">{error}</div>}

        <GraphFlow
          nodes={NODES}
          activeNode={currentNode}
          completedNodes={completedNodes}
        />

        <div className="panels">
          <TokenStream tokens={tokens} />
          <EventLog events={events} />
        </div>
      </main>
    </div>
  );
}

export default App;
```

## WebSocket vs SSE 선택

| 상황 | 권장 방식 |
|------|----------|
| 단순 출력 스트리밍 | SSE |
| 사용자 중단/재개 필요 | WebSocket |
| 채팅 인터페이스 | WebSocket |
| 진행 상황 모니터링 | SSE |
| 양방향 통신 필요 | WebSocket |
| 간단한 구현 우선 | SSE |

## 다음 단계

- [React 컴포넌트](/docs/real-time-ui/react-components) - UI 컴포넌트 상세
- [아키텍처 가이드](/docs/architecture/overview) - 전체 시스템 설계
