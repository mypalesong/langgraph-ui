---
sidebar_position: 2
---

# WebSocket 구현

FastAPI와 React를 사용한 WebSocket 기반 실시간 에이전트 스트리밍 구현입니다.

## 백엔드 구현 (FastAPI)

### 기본 WebSocket 서버

```python
# backend/main.py
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from typing import TypedDict
from datetime import datetime
import json
import asyncio

from langgraph.graph import StateGraph, START, END
from langchain_openai import ChatOpenAI

app = FastAPI()

# CORS 설정
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 연결된 WebSocket 관리
class ConnectionManager:
    def __init__(self):
        self.active_connections: list[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        self.active_connections.remove(websocket)

    async def send_json(self, websocket: WebSocket, data: dict):
        await websocket.send_json(data)

manager = ConnectionManager()
```

### 에이전트 그래프 정의

```python
# backend/graph.py
from typing import TypedDict, Annotated
from langgraph.graph import StateGraph, START, END
from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage, AIMessage

class AgentState(TypedDict):
    messages: list
    current_node: str
    research_results: list
    analysis: str
    report: str

def create_graph():
    llm = ChatOpenAI(model="gpt-4o-mini", streaming=True)

    async def research_node(state: AgentState) -> AgentState:
        # 실제 리서치 로직
        results = ["Finding 1", "Finding 2", "Finding 3"]
        return {
            **state,
            "current_node": "research",
            "research_results": results
        }

    async def analyze_node(state: AgentState) -> AgentState:
        # LLM 분석
        response = await llm.ainvoke([
            HumanMessage(content=f"Analyze: {state['research_results']}")
        ])
        return {
            **state,
            "current_node": "analyze",
            "analysis": response.content
        }

    async def report_node(state: AgentState) -> AgentState:
        # 보고서 생성
        response = await llm.ainvoke([
            HumanMessage(content=f"Create report from: {state['analysis']}")
        ])
        return {
            **state,
            "current_node": "report",
            "report": response.content
        }

    # 그래프 구성
    graph = StateGraph(AgentState)
    graph.add_node("research", research_node)
    graph.add_node("analyze", analyze_node)
    graph.add_node("report", report_node)

    graph.add_edge(START, "research")
    graph.add_edge("research", "analyze")
    graph.add_edge("analyze", "report")
    graph.add_edge("report", END)

    return graph.compile()

agent_graph = create_graph()
```

### WebSocket 엔드포인트

```python
# backend/main.py (계속)
from graph import agent_graph

def format_event(event: dict) -> dict:
    """이벤트를 프론트엔드 형식으로 변환"""
    event_type = event.get("event", "")
    result = {
        "timestamp": datetime.now().isoformat(),
        "raw_type": event_type
    }

    # 노드 시작
    if event_type == "on_chain_start":
        metadata = event.get("metadata", {})
        if metadata.get("langgraph_node"):
            result["type"] = "node_start"
            result["node"] = event.get("name", "unknown")

    # 노드 종료
    elif event_type == "on_chain_end":
        metadata = event.get("metadata", {})
        if metadata.get("langgraph_node"):
            result["type"] = "node_end"
            result["node"] = event.get("name", "unknown")
            result["output"] = event.get("data", {}).get("output", {})

    # 상태 업데이트
    elif event_type == "on_chain_stream":
        chunk = event.get("data", {}).get("chunk", {})
        if chunk:
            result["type"] = "state_update"
            result["state"] = chunk

    # LLM 토큰
    elif event_type == "on_chat_model_stream":
        chunk = event.get("data", {}).get("chunk")
        if chunk and hasattr(chunk, "content") and chunk.content:
            result["type"] = "token"
            result["token"] = chunk.content

    # 도구 호출
    elif event_type == "on_tool_start":
        result["type"] = "tool_start"
        result["tool"] = event.get("name", "unknown")
        result["input"] = event.get("data", {}).get("input", "")

    elif event_type == "on_tool_end":
        result["type"] = "tool_end"
        result["tool"] = event.get("name", "unknown")
        result["output"] = str(event.get("data", {}).get("output", ""))[:500]

    # 커스텀 이벤트
    elif event_type == "on_custom_event":
        result["type"] = "custom"
        result["name"] = event.get("name", "")
        result["data"] = event.get("data", {})

    else:
        result["type"] = "unknown"

    return result


@app.websocket("/ws/agent")
async def agent_websocket(websocket: WebSocket):
    """에이전트 실행 WebSocket 엔드포인트"""
    await manager.connect(websocket)

    try:
        while True:
            # 클라이언트로부터 메시지 수신
            data = await websocket.receive_json()
            action = data.get("action", "")

            if action == "start":
                # 에이전트 실행 시작
                input_data = data.get("input", {})
                initial_state = {
                    "messages": input_data.get("messages", []),
                    "current_node": "",
                    "research_results": [],
                    "analysis": "",
                    "report": ""
                }

                # 시작 알림
                await manager.send_json(websocket, {
                    "type": "started",
                    "timestamp": datetime.now().isoformat()
                })

                # 이벤트 스트리밍
                async for event in agent_graph.astream_events(
                    initial_state,
                    version="v2"
                ):
                    formatted = format_event(event)
                    if formatted["type"] != "unknown":
                        await manager.send_json(websocket, formatted)

                # 완료 알림
                await manager.send_json(websocket, {
                    "type": "completed",
                    "timestamp": datetime.now().isoformat()
                })

            elif action == "cancel":
                # 실행 취소 (구현 필요시)
                await manager.send_json(websocket, {
                    "type": "cancelled"
                })

    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception as e:
        await manager.send_json(websocket, {
            "type": "error",
            "message": str(e)
        })
        manager.disconnect(websocket)
```

### 서버 실행

```bash
# 개발 서버 실행
uvicorn main:app --reload --port 8000
```

## 프론트엔드 구현 (React)

### WebSocket 훅

```typescript
// frontend/src/hooks/useWebSocket.ts
import { useRef, useState, useCallback, useEffect } from 'react';

interface AgentEvent {
  type: string;
  timestamp: string;
  node?: string;
  token?: string;
  state?: Record<string, unknown>;
  output?: Record<string, unknown>;
  tool?: string;
  input?: string;
  data?: unknown;
  message?: string;
}

interface UseWebSocketReturn {
  isConnected: boolean;
  isStreaming: boolean;
  events: AgentEvent[];
  tokens: string[];
  currentNode: string | null;
  completedNodes: string[];
  error: string | null;
  startAgent: (input: Record<string, unknown>) => void;
  cancelAgent: () => void;
  disconnect: () => void;
}

export function useWebSocket(url: string): UseWebSocketReturn {
  const wsRef = useRef<WebSocket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [tokens, setTokens] = useState<string[]>([]);
  const [currentNode, setCurrentNode] = useState<string | null>(null);
  const [completedNodes, setCompletedNodes] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  // WebSocket 연결
  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    const ws = new WebSocket(url);

    ws.onopen = () => {
      setIsConnected(true);
      setError(null);
    };

    ws.onmessage = (event) => {
      const data: AgentEvent = JSON.parse(event.data);
      setEvents(prev => [...prev, data]);

      // 이벤트 타입별 처리
      switch (data.type) {
        case 'started':
          setIsStreaming(true);
          setTokens([]);
          setCurrentNode(null);
          setCompletedNodes([]);
          break;

        case 'node_start':
          setCurrentNode(data.node || null);
          break;

        case 'node_end':
          if (data.node) {
            setCompletedNodes(prev => [...prev, data.node!]);
          }
          setCurrentNode(null);
          break;

        case 'token':
          if (data.token) {
            setTokens(prev => [...prev, data.token!]);
          }
          break;

        case 'completed':
          setIsStreaming(false);
          break;

        case 'error':
          setError(data.message || 'Unknown error');
          setIsStreaming(false);
          break;
      }
    };

    ws.onclose = () => {
      setIsConnected(false);
      setIsStreaming(false);
    };

    ws.onerror = () => {
      setError('WebSocket connection error');
    };

    wsRef.current = ws;
  }, [url]);

  // 에이전트 시작
  const startAgent = useCallback((input: Record<string, unknown>) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      connect();
      // 연결 후 시작
      setTimeout(() => {
        wsRef.current?.send(JSON.stringify({ action: 'start', input }));
      }, 100);
    } else {
      setEvents([]);
      wsRef.current.send(JSON.stringify({ action: 'start', input }));
    }
  }, [connect]);

  // 에이전트 취소
  const cancelAgent = useCallback(() => {
    wsRef.current?.send(JSON.stringify({ action: 'cancel' }));
  }, []);

  // 연결 해제
  const disconnect = useCallback(() => {
    wsRef.current?.close();
    wsRef.current = null;
  }, []);

  // 컴포넌트 언마운트 시 정리
  useEffect(() => {
    return () => {
      wsRef.current?.close();
    };
  }, []);

  return {
    isConnected,
    isStreaming,
    events,
    tokens,
    currentNode,
    completedNodes,
    error,
    startAgent,
    cancelAgent,
    disconnect
  };
}
```

### 메인 컴포넌트

```typescript
// frontend/src/App.tsx
import React, { useState } from 'react';
import { useWebSocket } from './hooks/useWebSocket';
import { GraphFlow } from './components/GraphFlow';
import { TokenStream } from './components/TokenStream';
import { StatePanel } from './components/StatePanel';
import { EventLog } from './components/EventLog';
import './App.css';

const NODES = ['research', 'analyze', 'report'];

function App() {
  const [query, setQuery] = useState('');
  const {
    isConnected,
    isStreaming,
    events,
    tokens,
    currentNode,
    completedNodes,
    error,
    startAgent
  } = useWebSocket('ws://localhost:8000/ws/agent');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      startAgent({ messages: [query] });
    }
  };

  // 최신 상태 추출
  const latestState = events
    .filter(e => e.type === 'state_update')
    .pop()?.state || {};

  return (
    <div className="app">
      <header>
        <h1>LangGraph Agent Monitor</h1>
        <div className={`status ${isConnected ? 'connected' : 'disconnected'}`}>
          {isConnected ? 'Connected' : 'Disconnected'}
        </div>
      </header>

      <main>
        {/* 입력 폼 */}
        <form onSubmit={handleSubmit} className="input-form">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Enter your query..."
            disabled={isStreaming}
          />
          <button type="submit" disabled={isStreaming || !query.trim()}>
            {isStreaming ? 'Running...' : 'Start'}
          </button>
        </form>

        {error && <div className="error">{error}</div>}

        {/* 그래프 플로우 */}
        <section className="graph-section">
          <h2>Execution Flow</h2>
          <GraphFlow
            nodes={NODES}
            activeNode={currentNode}
            completedNodes={completedNodes}
          />
        </section>

        <div className="panels">
          {/* 토큰 스트림 */}
          <section className="token-section">
            <h2>LLM Output</h2>
            <TokenStream tokens={tokens} />
          </section>

          {/* 상태 패널 */}
          <section className="state-section">
            <h2>Current State</h2>
            <StatePanel state={latestState} />
          </section>
        </div>

        {/* 이벤트 로그 */}
        <section className="events-section">
          <h2>Event Log</h2>
          <EventLog events={events} />
        </section>
      </main>
    </div>
  );
}

export default App;
```

### CSS 스타일

```css
/* frontend/src/App.css */
.app {
  max-width: 1200px;
  margin: 0 auto;
  padding: 20px;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
}

header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
}

.status {
  padding: 8px 16px;
  border-radius: 20px;
  font-size: 14px;
}

.status.connected {
  background: #d4edda;
  color: #155724;
}

.status.disconnected {
  background: #f8d7da;
  color: #721c24;
}

.input-form {
  display: flex;
  gap: 10px;
  margin-bottom: 20px;
}

.input-form input {
  flex: 1;
  padding: 12px;
  border: 1px solid #ddd;
  border-radius: 8px;
  font-size: 16px;
}

.input-form button {
  padding: 12px 24px;
  background: #007bff;
  color: white;
  border: none;
  border-radius: 8px;
  cursor: pointer;
}

.input-form button:disabled {
  background: #ccc;
  cursor: not-allowed;
}

.error {
  padding: 12px;
  background: #f8d7da;
  color: #721c24;
  border-radius: 8px;
  margin-bottom: 20px;
}

.panels {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 20px;
  margin: 20px 0;
}

section {
  background: #f8f9fa;
  border-radius: 8px;
  padding: 16px;
}

section h2 {
  margin: 0 0 16px 0;
  font-size: 18px;
  color: #333;
}

/* 그래프 플로우 */
.graph-flow {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 20px;
}

.node-container {
  display: flex;
  align-items: center;
  gap: 8px;
}

.node {
  padding: 12px 24px;
  border: 2px solid #ddd;
  border-radius: 8px;
  background: white;
  transition: all 0.3s ease;
}

.node.active {
  border-color: #007bff;
  background: #e7f1ff;
  animation: pulse 1s infinite;
}

.node.completed {
  border-color: #28a745;
  background: #d4edda;
}

.edge {
  color: #999;
  font-size: 20px;
}

@keyframes pulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.05); }
}

/* 토큰 스트림 */
.token-stream {
  background: #1e1e1e;
  color: #d4d4d4;
  padding: 16px;
  border-radius: 8px;
  font-family: 'Fira Code', monospace;
  min-height: 200px;
  max-height: 400px;
  overflow-y: auto;
  white-space: pre-wrap;
}

.cursor {
  animation: blink 1s infinite;
}

@keyframes blink {
  0%, 50% { opacity: 1; }
  51%, 100% { opacity: 0; }
}

/* 상태 패널 */
.state-panel pre {
  background: white;
  padding: 12px;
  border-radius: 4px;
  overflow-x: auto;
  font-size: 12px;
}

/* 이벤트 로그 */
.event-log {
  max-height: 300px;
  overflow-y: auto;
}

.event-item {
  padding: 8px;
  border-bottom: 1px solid #eee;
  font-size: 12px;
  font-family: monospace;
}

.event-item:last-child {
  border-bottom: none;
}
```

## 다음 단계

- [SSE 구현](/docs/real-time-ui/sse) - 더 간단한 대안
- [React 컴포넌트](/docs/real-time-ui/react-components) - 상세 컴포넌트 구현
