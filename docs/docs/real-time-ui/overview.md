---
sidebar_position: 1
---

# 실시간 Web UI 개요

LangGraph 에이전트의 실행 과정을 Web UI에서 실시간으로 시각화하는 방법입니다.

## 목표

```
┌─────────────────────────────────────────────────────────────────┐
│                    Real-time Web UI                              │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │                     Graph Flow View                      │    │
│  │                                                          │    │
│  │    [START] ──▶ [Research] ──▶ [Analyze] ──▶ [Report]    │    │
│  │                    ↑                                     │    │
│  │              (currently active - highlighted)            │    │
│  └─────────────────────────────────────────────────────────┘    │
│                                                                  │
│  ┌──────────────────────┐  ┌──────────────────────────────┐    │
│  │    State Panel        │  │    Token Stream              │    │
│  │    ───────────────    │  │    ────────────────          │    │
│  │    messages: [...]    │  │    The analysis shows...     │    │
│  │    current_step:      │  │    that the data indicates   │    │
│  │      "research"       │  │    a strong correlation...█  │    │
│  │    progress: 45%      │  │                              │    │
│  └──────────────────────┘  └──────────────────────────────┘    │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

## 통신 방식 비교

### WebSocket vs SSE

| 특성 | WebSocket | SSE (Server-Sent Events) |
|------|-----------|--------------------------|
| 방향 | 양방향 | 단방향 (서버→클라이언트) |
| 프로토콜 | ws:// / wss:// | HTTP |
| 재연결 | 수동 구현 | 자동 |
| 복잡도 | 중간 | 낮음 |
| 사용 사례 | 실시간 대화 | 스트리밍 출력 |

### 권장 사항

- **양방향 통신 필요**: WebSocket
- **출력 스트리밍만**: SSE
- **간단한 구현**: SSE 우선 고려

## 아키텍처 개요

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   React     │────▶│   FastAPI   │────▶│  LangGraph  │
│   Frontend  │◀────│   Backend   │◀────│   Agent     │
└─────────────┘     └─────────────┘     └─────────────┘
      │                    │                   │
      │     WebSocket/     │    Callback/      │
      │        SSE         │   astream_events  │
      └────────────────────┴───────────────────┘
```

## 구현 옵션

### 1. FastAPI + WebSocket

```python
# backend/main.py
from fastapi import FastAPI, WebSocket
from langgraph.graph import StateGraph

app = FastAPI()

@app.websocket("/ws/agent")
async def agent_websocket(websocket: WebSocket):
    await websocket.accept()

    # 입력 받기
    data = await websocket.receive_json()

    # 에이전트 실행 및 스트리밍
    async for event in graph.astream_events(data["input"], version="v2"):
        await websocket.send_json(format_event(event))

    await websocket.close()
```

### 2. FastAPI + SSE

```python
# backend/main.py
from fastapi import FastAPI
from fastapi.responses import StreamingResponse
import json

app = FastAPI()

@app.post("/api/agent/stream")
async def agent_stream(request: AgentRequest):
    async def event_generator():
        async for event in graph.astream_events(request.input, version="v2"):
            yield f"data: {json.dumps(format_event(event))}\n\n"
        yield "data: {\"type\": \"complete\"}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream"
    )
```

### 3. React 클라이언트

```typescript
// frontend/src/hooks/useAgentStream.ts
import { useState, useCallback } from 'react';

interface AgentEvent {
  type: string;
  node?: string;
  token?: string;
  state?: Record<string, unknown>;
}

export function useAgentStream() {
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);

  const startStream = useCallback(async (input: Record<string, unknown>) => {
    setIsStreaming(true);
    setEvents([]);

    // WebSocket 연결
    const ws = new WebSocket('ws://localhost:8000/ws/agent');

    ws.onopen = () => {
      ws.send(JSON.stringify({ input }));
    };

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      setEvents(prev => [...prev, data]);
    };

    ws.onclose = () => {
      setIsStreaming(false);
    };

    return () => ws.close();
  }, []);

  return { events, isStreaming, startStream };
}
```

## 핵심 UI 컴포넌트

### 1. 그래프 플로우 뷰

노드 실행 상태를 시각화:

```typescript
// frontend/src/components/GraphFlow.tsx
interface GraphFlowProps {
  nodes: string[];
  activeNode: string | null;
  completedNodes: string[];
}

function GraphFlow({ nodes, activeNode, completedNodes }: GraphFlowProps) {
  return (
    <div className="graph-flow">
      {nodes.map((node, index) => (
        <div key={node} className="node-container">
          <div
            className={`node ${
              activeNode === node ? 'active' :
              completedNodes.includes(node) ? 'completed' : ''
            }`}
          >
            {node}
          </div>
          {index < nodes.length - 1 && <div className="edge">→</div>}
        </div>
      ))}
    </div>
  );
}
```

### 2. 토큰 스트리밍 뷰

LLM 출력을 실시간으로 표시:

```typescript
// frontend/src/components/TokenStream.tsx
interface TokenStreamProps {
  tokens: string[];
}

function TokenStream({ tokens }: TokenStreamProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // 자동 스크롤
    if (containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [tokens]);

  return (
    <div ref={containerRef} className="token-stream">
      {tokens.join('')}
      <span className="cursor">█</span>
    </div>
  );
}
```

### 3. 상태 패널

현재 그래프 상태 표시:

```typescript
// frontend/src/components/StatePanel.tsx
interface StatePanelProps {
  state: Record<string, unknown>;
}

function StatePanel({ state }: StatePanelProps) {
  return (
    <div className="state-panel">
      <h3>Current State</h3>
      <pre>{JSON.stringify(state, null, 2)}</pre>
    </div>
  );
}
```

## 다음 단계

- [WebSocket 구현](/docs/real-time-ui/websocket) - 상세 WebSocket 가이드
- [SSE 구현](/docs/real-time-ui/sse) - Server-Sent Events 가이드
- [React 컴포넌트](/docs/real-time-ui/react-components) - UI 컴포넌트 상세
