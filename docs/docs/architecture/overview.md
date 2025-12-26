---
sidebar_position: 1
---

# 아키텍처 개요

LangGraph 에이전트 트레이싱 및 실시간 Web UI 시스템의 전체 아키텍처입니다.

## 시스템 아키텍처

```
┌────────────────────────────────────────────────────────────────────────┐
│                           Client Layer                                  │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │                        React Application                          │  │
│  │  ┌────────────┐  ┌────────────┐  ┌────────────┐  ┌────────────┐  │  │
│  │  │ GraphFlow  │  │TokenStream │  │ StatePanel │  │  EventLog  │  │  │
│  │  └────────────┘  └────────────┘  └────────────┘  └────────────┘  │  │
│  │         │              │              │              │            │  │
│  │         └──────────────┴──────────────┴──────────────┘            │  │
│  │                              │                                     │  │
│  │                    ┌─────────┴─────────┐                          │  │
│  │                    │    Event Manager   │                          │  │
│  │                    │  (useWebSocket/    │                          │  │
│  │                    │   useSSE hook)     │                          │  │
│  │                    └─────────┬─────────┘                          │  │
│  └──────────────────────────────│────────────────────────────────────┘  │
└─────────────────────────────────│───────────────────────────────────────┘
                                  │
                    WebSocket / SSE Connection
                                  │
┌─────────────────────────────────│───────────────────────────────────────┐
│                           API Layer                                      │
│  ┌──────────────────────────────│────────────────────────────────────┐  │
│  │                        FastAPI Server                              │  │
│  │  ┌────────────────────────────────────────────────────────────┐   │  │
│  │  │                    WebSocket / SSE Endpoints                │   │  │
│  │  │  /ws/agent          /api/agent/stream         /api/health   │   │  │
│  │  └──────────────────────────┬─────────────────────────────────┘   │  │
│  │                             │                                      │  │
│  │  ┌──────────────────────────┴─────────────────────────────────┐   │  │
│  │  │                    Event Formatter                          │   │  │
│  │  │  format_event() - LangGraph events → Client events          │   │  │
│  │  └──────────────────────────┬─────────────────────────────────┘   │  │
│  └──────────────────────────────│────────────────────────────────────┘  │
└─────────────────────────────────│───────────────────────────────────────┘
                                  │
                         astream_events / Callbacks
                                  │
┌─────────────────────────────────│───────────────────────────────────────┐
│                         LangGraph Layer                                  │
│  ┌──────────────────────────────│────────────────────────────────────┐  │
│  │                    Compiled StateGraph                             │  │
│  │                             │                                      │  │
│  │  ┌──────────┐    ┌──────────┴──────────┐    ┌──────────┐          │  │
│  │  │  START   │───▶│   Node Execution    │───▶│   END    │          │  │
│  │  └──────────┘    │  ┌──────────────┐   │    └──────────┘          │  │
│  │                  │  │ Tracing Hook │   │                          │  │
│  │                  │  └──────────────┘   │                          │  │
│  │                  └─────────────────────┘                          │  │
│  │                             │                                      │  │
│  │  ┌──────────────────────────┴─────────────────────────────────┐   │  │
│  │  │                    Callback System                          │   │  │
│  │  │  on_chain_start/end, on_llm_*, on_tool_*, on_custom_event   │   │  │
│  │  └────────────────────────────────────────────────────────────┘   │  │
│  └────────────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────────┘
                                  │
                        Optional: External Observability
                                  │
┌─────────────────────────────────│───────────────────────────────────────┐
│                       Observability Layer                                │
│  ┌────────────────┐  ┌────────────────┐  ┌────────────────┐             │
│  │   LangSmith    │  │    Langfuse    │  │   Custom DB    │             │
│  │   (Cloud)      │  │   (Self-host)  │  │   (Optional)   │             │
│  └────────────────┘  └────────────────┘  └────────────────┘             │
└──────────────────────────────────────────────────────────────────────────┘
```

## 데이터 플로우

### 1. 요청 플로우

```
User Input → React Form → WebSocket/HTTP → FastAPI → LangGraph
```

### 2. 이벤트 플로우

```
LangGraph Node Execution
        │
        ▼
Callback Handler / astream_events
        │
        ▼
Event Formatter (format_event)
        │
        ▼
WebSocket / SSE Stream
        │
        ▼
React Event Manager
        │
        ├──▶ GraphFlow (node status)
        ├──▶ TokenStream (LLM output)
        ├──▶ StatePanel (state updates)
        └──▶ EventLog (all events)
```

## 핵심 컴포넌트

### Backend

| 컴포넌트 | 역할 | 기술 |
|----------|------|------|
| FastAPI Server | HTTP/WebSocket 서버 | FastAPI, Uvicorn |
| Event Formatter | 이벤트 변환 | Python |
| LangGraph | 에이전트 실행 | LangGraph, LangChain |
| Callback Handler | 이벤트 캡처 | BaseCallbackHandler |

### Frontend

| 컴포넌트 | 역할 | 기술 |
|----------|------|------|
| Event Manager | 연결 관리 | React Hooks |
| GraphFlow | 플로우 시각화 | React, CSS |
| TokenStream | 토큰 표시 | React |
| StatePanel | 상태 표시 | React |
| EventLog | 이벤트 로그 | React |

## 이벤트 타입

### LangGraph 원본 이벤트

```python
# astream_events에서 발생하는 이벤트 타입
event_types = [
    "on_chain_start",      # 체인/노드 시작
    "on_chain_end",        # 체인/노드 종료
    "on_chain_stream",     # 상태 스트림
    "on_chat_model_start", # LLM 호출 시작
    "on_chat_model_stream",# LLM 토큰 스트림
    "on_chat_model_end",   # LLM 호출 종료
    "on_tool_start",       # 도구 호출 시작
    "on_tool_end",         # 도구 호출 종료
    "on_custom_event",     # 커스텀 이벤트
]
```

### 클라이언트 이벤트

```typescript
// 프론트엔드로 전송되는 이벤트 타입
type ClientEventType =
  | "started"       // 실행 시작
  | "node_start"    // 노드 시작
  | "node_end"      // 노드 종료
  | "token"         // LLM 토큰
  | "state_update"  // 상태 업데이트
  | "tool_start"    // 도구 시작
  | "tool_end"      // 도구 종료
  | "custom"        // 커스텀 이벤트
  | "completed"     // 실행 완료
  | "error";        // 에러
```

## 확장 포인트

### 1. 커스텀 이벤트 추가

```python
# backend: 노드에서 커스텀 이벤트 발생
from langchain_core.callbacks.manager import adispatch_custom_event

async def my_node(state):
    await adispatch_custom_event("my_event", {"data": "value"})
    return state
```

```typescript
// frontend: 커스텀 이벤트 처리
switch (event.type) {
  case 'custom':
    if (event.name === 'my_event') {
      // 특별한 처리
    }
    break;
}
```

### 2. 새로운 시각화 컴포넌트

```typescript
// 새 컴포넌트 추가
function ToolExecution({ events }: Props) {
  const toolEvents = events.filter(e =>
    e.type === 'tool_start' || e.type === 'tool_end'
  );

  return (
    <div className="tool-execution">
      {toolEvents.map(renderToolEvent)}
    </div>
  );
}
```

### 3. 외부 관찰 도구 연동

```python
# LangSmith + 커스텀 핸들러 조합
from langsmith import traceable
from your_handler import CustomWebSocketHandler

@traceable(name="my_graph")
async def run_graph(input_data, websocket):
    handler = CustomWebSocketHandler(websocket)
    config = {"callbacks": [handler]}
    return await graph.ainvoke(input_data, config=config)
```

## 배포 아키텍처

### 개발 환경

```
┌─────────────────┐     ┌─────────────────┐
│   React Dev     │────▶│   FastAPI Dev   │
│   localhost:3000│     │   localhost:8000│
└─────────────────┘     └─────────────────┘
```

### 프로덕션 환경

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│     Nginx       │────▶│   FastAPI       │────▶│   LangGraph     │
│   (Reverse      │     │   (Uvicorn +    │     │   Workers       │
│    Proxy)       │     │    Workers)     │     │                 │
└─────────────────┘     └─────────────────┘     └─────────────────┘
         │
         ▼
┌─────────────────┐
│  Static Files   │
│  (React Build)  │
└─────────────────┘
```

## 다음 단계

- [프로젝트 구조](/docs/architecture/project-structure) - 권장 디렉토리 구조
- [전체 예제](/docs/examples/full-stack) - 완전한 구현 예제
