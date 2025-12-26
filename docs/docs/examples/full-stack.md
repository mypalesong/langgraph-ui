---
sidebar_position: 1
---

# 전체 구현 예제

LangGraph 에이전트 트레이싱과 실시간 Web UI의 완전한 구현 예제입니다.

## 프로젝트 개요

이 예제에서는 다음을 구현합니다:

- **리서치 에이전트**: 질문을 받아 리서치하고 분석하여 보고서를 생성
- **실시간 UI**: 에이전트 실행 과정을 실시간으로 시각화
- **WebSocket 통신**: 양방향 실시간 통신

## 백엔드 구현

### requirements.txt

```text
langgraph>=0.2.0
langchain-core>=0.3.0
langchain-openai>=0.2.0
fastapi>=0.100.0
uvicorn>=0.30.0
websockets>=12.0
python-dotenv>=1.0.0
```

### main.py

```python
"""
LangGraph Agent Tracing Server
완전한 구현 예제
"""
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from typing import TypedDict, List, Annotated
from datetime import datetime
from dotenv import load_dotenv
import json
import asyncio

from langgraph.graph import StateGraph, START, END
from langgraph.graph.message import add_messages
from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage, AIMessage, SystemMessage
from langchain_core.callbacks.manager import adispatch_custom_event

load_dotenv()

app = FastAPI(title="LangGraph Agent Tracing")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ============ State Definition ============

class AgentState(TypedDict):
    messages: Annotated[List, add_messages]
    current_node: str
    query: str
    research_results: List[str]
    analysis: str
    report: str
    progress: float

# ============ LLM Setup ============

llm = ChatOpenAI(model="gpt-4o-mini", streaming=True)

# ============ Node Functions ============

async def research_node(state: AgentState) -> AgentState:
    """리서치를 수행하는 노드"""

    # 진행 상황 알림
    await adispatch_custom_event(
        "progress_update",
        {"node": "research", "progress": 0.1, "message": "Starting research..."}
    )

    query = state.get("query", "")

    # 리서치 시뮬레이션 (실제로는 검색 API 사용)
    await asyncio.sleep(0.5)  # 실제 작업 시뮬레이션

    research_results = [
        f"Finding 1: Key information about {query}",
        f"Finding 2: Related concepts and context",
        f"Finding 3: Recent developments in this area"
    ]

    await adispatch_custom_event(
        "progress_update",
        {"node": "research", "progress": 0.3, "message": f"Found {len(research_results)} results"}
    )

    return {
        **state,
        "current_node": "research",
        "research_results": research_results,
        "progress": 0.33
    }


async def analyze_node(state: AgentState) -> AgentState:
    """리서치 결과를 분석하는 노드"""

    await adispatch_custom_event(
        "progress_update",
        {"node": "analyze", "progress": 0.4, "message": "Analyzing research results..."}
    )

    research_text = "\n".join(state.get("research_results", []))

    messages = [
        SystemMessage(content="You are a research analyst. Provide a concise analysis."),
        HumanMessage(content=f"Analyze these findings:\n{research_text}")
    ]

    response = await llm.ainvoke(messages)

    await adispatch_custom_event(
        "progress_update",
        {"node": "analyze", "progress": 0.6, "message": "Analysis completed"}
    )

    return {
        **state,
        "current_node": "analyze",
        "analysis": response.content,
        "messages": [response],
        "progress": 0.66
    }


async def report_node(state: AgentState) -> AgentState:
    """최종 보고서를 생성하는 노드"""

    await adispatch_custom_event(
        "progress_update",
        {"node": "report", "progress": 0.7, "message": "Generating report..."}
    )

    messages = [
        SystemMessage(content="Create a brief, well-structured report."),
        HumanMessage(content=f"""
Query: {state.get('query', '')}
Analysis: {state.get('analysis', '')}

Create a concise report with key findings and recommendations.
""")
    ]

    response = await llm.ainvoke(messages)

    await adispatch_custom_event(
        "progress_update",
        {"node": "report", "progress": 1.0, "message": "Report completed"}
    )

    return {
        **state,
        "current_node": "report",
        "report": response.content,
        "messages": [response],
        "progress": 1.0
    }

# ============ Graph Builder ============

def build_agent_graph():
    """에이전트 그래프 구성"""
    graph = StateGraph(AgentState)

    # 노드 추가
    graph.add_node("research", research_node)
    graph.add_node("analyze", analyze_node)
    graph.add_node("report", report_node)

    # 엣지 정의
    graph.add_edge(START, "research")
    graph.add_edge("research", "analyze")
    graph.add_edge("analyze", "report")
    graph.add_edge("report", END)

    return graph.compile()

# 그래프 인스턴스 생성
agent_graph = build_agent_graph()

# ============ Event Formatter ============

def format_event(event: dict) -> dict:
    """LangGraph 이벤트를 클라이언트 형식으로 변환"""
    event_type = event.get("event", "")
    metadata = event.get("metadata", {})

    result = {
        "timestamp": datetime.now().isoformat(),
        "type": "unknown",
        "raw_type": event_type
    }

    is_node = metadata.get("langgraph_node", False)

    # 노드 시작
    if event_type == "on_chain_start" and is_node:
        result["type"] = "node_start"
        result["node"] = event.get("name", "unknown")

    # 노드 종료
    elif event_type == "on_chain_end" and is_node:
        result["type"] = "node_end"
        result["node"] = event.get("name", "unknown")
        output = event.get("data", {}).get("output", {})
        if isinstance(output, dict):
            result["progress"] = output.get("progress", 0)

    # 상태 스트림
    elif event_type == "on_chain_stream":
        chunk = event.get("data", {}).get("chunk", {})
        if chunk and isinstance(chunk, dict):
            result["type"] = "state_update"
            result["state"] = {
                k: v for k, v in chunk.items()
                if k in ["current_node", "progress", "research_results"]
            }

    # LLM 토큰 스트리밍
    elif event_type == "on_chat_model_stream":
        chunk = event.get("data", {}).get("chunk")
        if chunk and hasattr(chunk, "content") and chunk.content:
            result["type"] = "token"
            result["token"] = chunk.content

    # 커스텀 이벤트
    elif event_type == "on_custom_event":
        result["type"] = "custom"
        result["name"] = event.get("name", "")
        result["data"] = event.get("data", {})

    return result

# ============ WebSocket Endpoint ============

class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def send_json(self, websocket: WebSocket, data: dict):
        try:
            await websocket.send_json(data)
        except Exception as e:
            print(f"Send error: {e}")

manager = ConnectionManager()


@app.websocket("/ws/agent")
async def agent_websocket(websocket: WebSocket):
    """에이전트 실행 WebSocket 엔드포인트"""
    await manager.connect(websocket)

    try:
        while True:
            data = await websocket.receive_json()
            action = data.get("action", "")

            if action == "start":
                query = data.get("query", "")

                # 초기 상태
                initial_state = {
                    "messages": [],
                    "current_node": "",
                    "query": query,
                    "research_results": [],
                    "analysis": "",
                    "report": "",
                    "progress": 0.0
                }

                # 시작 알림
                await manager.send_json(websocket, {
                    "type": "started",
                    "timestamp": datetime.now().isoformat(),
                    "query": query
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

            elif action == "ping":
                await manager.send_json(websocket, {"type": "pong"})

    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception as e:
        await manager.send_json(websocket, {
            "type": "error",
            "message": str(e),
            "timestamp": datetime.now().isoformat()
        })
        manager.disconnect(websocket)


@app.get("/health")
async def health():
    return {"status": "healthy", "timestamp": datetime.now().isoformat()}


@app.get("/api/graph/nodes")
async def get_nodes():
    """그래프 노드 목록 반환"""
    return {
        "nodes": ["research", "analyze", "report"],
        "edges": [
            {"from": "START", "to": "research"},
            {"from": "research", "to": "analyze"},
            {"from": "analyze", "to": "report"},
            {"from": "report", "to": "END"}
        ]
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
```

## 프론트엔드 구현

### package.json

```json
{
  "name": "langgraph-tracing-ui",
  "version": "1.0.0",
  "dependencies": {
    "react": "^18.2.0",
    "react-dom": "^18.2.0",
    "typescript": "^5.0.0"
  },
  "scripts": {
    "start": "react-scripts start",
    "build": "react-scripts build"
  }
}
```

### src/App.tsx

```typescript
import React, { useState, useRef, useEffect, useCallback } from 'react';
import './App.css';

// ============ Types ============

interface AgentEvent {
  type: string;
  timestamp: string;
  node?: string;
  token?: string;
  state?: Record<string, unknown>;
  name?: string;
  data?: {
    node?: string;
    progress?: number;
    message?: string;
  };
  message?: string;
  progress?: number;
  query?: string;
}

// ============ Components ============

function GraphFlow({
  nodes,
  activeNode,
  completedNodes
}: {
  nodes: string[];
  activeNode: string | null;
  completedNodes: string[];
}) {
  const getStatus = (node: string) => {
    if (activeNode === node) return 'active';
    if (completedNodes.includes(node)) return 'completed';
    return 'pending';
  };

  return (
    <div className="graph-flow">
      <div className="node start">START</div>
      <div className="edge"></div>
      {nodes.map((node, i) => (
        <React.Fragment key={node}>
          <div className={`node ${getStatus(node)}`}>
            {getStatus(node) === 'active' && <div className="spinner" />}
            {getStatus(node) === 'completed' && <span className="check">OK</span>}
            <span>{node}</span>
          </div>
          {i < nodes.length - 1 && <div className="edge"></div>}
        </React.Fragment>
      ))}
      <div className="edge"></div>
      <div className={`node end ${completedNodes.length === nodes.length ? 'completed' : ''}`}>
        END
      </div>
    </div>
  );
}

function TokenStream({ tokens, isStreaming }: { tokens: string[]; isStreaming: boolean }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ref.current) {
      ref.current.scrollTop = ref.current.scrollHeight;
    }
  }, [tokens]);

  return (
    <div className="token-stream" ref={ref}>
      {tokens.join('') || 'Waiting for LLM output...'}
      {isStreaming && <span className="cursor">|</span>}
    </div>
  );
}

function ProgressBar({ progress, message }: { progress: number; message: string }) {
  return (
    <div className="progress-container">
      <div className="progress-bar">
        <div className="progress-fill" style={{ width: `${progress * 100}%` }} />
      </div>
      <div className="progress-info">
        <span>{message}</span>
        <span>{Math.round(progress * 100)}%</span>
      </div>
    </div>
  );
}

function EventLog({ events }: { events: AgentEvent[] }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ref.current) {
      ref.current.scrollTop = ref.current.scrollHeight;
    }
  }, [events]);

  const formatTime = (ts: string) => new Date(ts).toLocaleTimeString();

  return (
    <div className="event-log" ref={ref}>
      {events.map((event, i) => (
        <div key={i} className={`event-item event-${event.type}`}>
          <span className="event-time">{formatTime(event.timestamp)}</span>
          <span className="event-type">[{event.type}]</span>
          {event.node && <span className="event-node">{event.node}</span>}
          {event.data?.message && <span className="event-msg">{event.data.message}</span>}
        </div>
      ))}
    </div>
  );
}

// ============ Main App ============

function App() {
  const [query, setQuery] = useState('');
  const [isConnected, setIsConnected] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [tokens, setTokens] = useState<string[]>([]);
  const [currentNode, setCurrentNode] = useState<string | null>(null);
  const [completedNodes, setCompletedNodes] = useState<string[]>([]);
  const [progress, setProgress] = useState(0);
  const [progressMessage, setProgressMessage] = useState('Ready');
  const [error, setError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const NODES = ['research', 'analyze', 'report'];

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    const ws = new WebSocket('ws://localhost:8000/ws/agent');

    ws.onopen = () => {
      setIsConnected(true);
      setError(null);
    };

    ws.onmessage = (e) => {
      const event: AgentEvent = JSON.parse(e.data);
      setEvents(prev => [...prev, event]);

      switch (event.type) {
        case 'started':
          setIsStreaming(true);
          setTokens([]);
          setCurrentNode(null);
          setCompletedNodes([]);
          setProgress(0);
          setProgressMessage('Starting...');
          break;

        case 'node_start':
          setCurrentNode(event.node || null);
          break;

        case 'node_end':
          if (event.node) {
            setCompletedNodes(prev => [...prev, event.node!]);
            setProgress(event.progress || 0);
          }
          setCurrentNode(null);
          break;

        case 'token':
          if (event.token) {
            setTokens(prev => [...prev, event.token!]);
          }
          break;

        case 'custom':
          if (event.name === 'progress_update' && event.data) {
            setProgress(event.data.progress || 0);
            setProgressMessage(event.data.message || '');
          }
          break;

        case 'completed':
          setIsStreaming(false);
          setProgressMessage('Completed!');
          break;

        case 'error':
          setError(event.message || 'Unknown error');
          setIsStreaming(false);
          break;
      }
    };

    ws.onclose = () => {
      setIsConnected(false);
      setIsStreaming(false);
    };

    ws.onerror = () => {
      setError('Connection failed');
    };

    wsRef.current = ws;
  }, []);

  const startAgent = () => {
    if (!query.trim()) return;

    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      connect();
      setTimeout(() => {
        wsRef.current?.send(JSON.stringify({ action: 'start', query }));
      }, 100);
    } else {
      setEvents([]);
      wsRef.current.send(JSON.stringify({ action: 'start', query }));
    }
  };

  useEffect(() => {
    connect();
    return () => wsRef.current?.close();
  }, [connect]);

  return (
    <div className="app">
      <header>
        <h1>LangGraph Agent Tracing</h1>
        <span className={`status ${isConnected ? 'connected' : ''}`}>
          {isConnected ? 'Connected' : 'Disconnected'}
        </span>
      </header>

      <main>
        <form onSubmit={(e) => { e.preventDefault(); startAgent(); }}>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Enter your research query..."
            disabled={isStreaming}
          />
          <button type="submit" disabled={isStreaming || !query.trim()}>
            {isStreaming ? 'Running...' : 'Start'}
          </button>
        </form>

        {error && <div className="error">{error}</div>}

        <ProgressBar progress={progress} message={progressMessage} />

        <section>
          <h2>Execution Flow</h2>
          <GraphFlow
            nodes={NODES}
            activeNode={currentNode}
            completedNodes={completedNodes}
          />
        </section>

        <div className="panels">
          <section>
            <h2>LLM Output</h2>
            <TokenStream tokens={tokens} isStreaming={isStreaming} />
          </section>

          <section>
            <h2>Events ({events.length})</h2>
            <EventLog events={events} />
          </section>
        </div>
      </main>
    </div>
  );
}

export default App;
```

### src/App.css

```css
* { box-sizing: border-box; margin: 0; padding: 0; }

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
  margin-bottom: 24px;
}

h1 { font-size: 24px; color: #333; }
h2 { font-size: 16px; color: #666; margin-bottom: 12px; }

.status {
  padding: 6px 12px;
  border-radius: 16px;
  font-size: 12px;
  background: #fce4ec;
  color: #c62828;
}

.status.connected {
  background: #e8f5e9;
  color: #2e7d32;
}

form {
  display: flex;
  gap: 12px;
  margin-bottom: 24px;
}

input {
  flex: 1;
  padding: 12px 16px;
  border: 1px solid #ddd;
  border-radius: 8px;
  font-size: 14px;
}

button {
  padding: 12px 24px;
  background: #1976d2;
  color: white;
  border: none;
  border-radius: 8px;
  cursor: pointer;
  font-size: 14px;
}

button:disabled {
  background: #bbb;
  cursor: not-allowed;
}

.error {
  padding: 12px;
  background: #ffebee;
  color: #c62828;
  border-radius: 8px;
  margin-bottom: 16px;
}

/* Progress */
.progress-container { margin-bottom: 24px; }
.progress-bar {
  height: 8px;
  background: #e0e0e0;
  border-radius: 4px;
  overflow: hidden;
}
.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, #42a5f5, #1976d2);
  transition: width 0.3s ease;
}
.progress-info {
  display: flex;
  justify-content: space-between;
  margin-top: 4px;
  font-size: 12px;
  color: #666;
}

/* Graph Flow */
.graph-flow {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 24px;
  background: #f5f5f5;
  border-radius: 8px;
  margin-bottom: 24px;
  flex-wrap: wrap;
}

.node {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 20px;
  background: white;
  border: 2px solid #ddd;
  border-radius: 8px;
  font-size: 14px;
  transition: all 0.3s ease;
}

.node.start, .node.end {
  background: #f0f0f0;
  font-size: 12px;
  padding: 8px 16px;
}

.node.active {
  border-color: #1976d2;
  background: #e3f2fd;
  box-shadow: 0 0 0 3px rgba(25, 118, 210, 0.2);
}

.node.completed {
  border-color: #4caf50;
  background: #e8f5e9;
}

.edge {
  width: 24px;
  height: 2px;
  background: #ccc;
}

.spinner {
  width: 16px;
  height: 16px;
  border: 2px solid #1976d2;
  border-top-color: transparent;
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

.check { color: #4caf50; font-weight: bold; }

@keyframes spin { to { transform: rotate(360deg); } }

/* Panels */
.panels {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 20px;
}

section {
  background: #fafafa;
  border-radius: 8px;
  padding: 16px;
}

/* Token Stream */
.token-stream {
  background: #1e1e1e;
  color: #d4d4d4;
  padding: 16px;
  border-radius: 6px;
  min-height: 200px;
  max-height: 300px;
  overflow-y: auto;
  font-family: 'Monaco', 'Consolas', monospace;
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-wrap;
}

.cursor {
  animation: blink 1s step-end infinite;
}

@keyframes blink { 50% { opacity: 0; } }

/* Event Log */
.event-log {
  max-height: 300px;
  overflow-y: auto;
}

.event-item {
  padding: 6px 8px;
  border-bottom: 1px solid #eee;
  font-size: 11px;
  font-family: monospace;
  display: flex;
  gap: 8px;
}

.event-time { color: #999; }
.event-type { color: #1976d2; font-weight: 500; }
.event-node { color: #4caf50; }
.event-msg { color: #666; }

.event-error .event-type { color: #c62828; }
.event-completed .event-type { color: #4caf50; }

@media (max-width: 768px) {
  .panels { grid-template-columns: 1fr; }
  .graph-flow { flex-direction: column; }
  .edge { width: 2px; height: 24px; }
}
```

## 실행 방법

### 1. 백엔드 실행

```bash
cd backend
pip install -r requirements.txt
python main.py
```

### 2. 프론트엔드 실행

```bash
cd frontend
npm install
npm start
```

### 3. 브라우저에서 확인

- Frontend: http://localhost:3000
- Backend API: http://localhost:8000
- WebSocket: ws://localhost:8000/ws/agent

## 테스트

1. 입력 필드에 질문 입력 (예: "What is machine learning?")
2. "Start" 버튼 클릭
3. 실시간으로:
   - 그래프 플로우에서 노드 상태 변화 확인
   - 프로그레스 바에서 진행 상황 확인
   - LLM 출력에서 토큰 스트리밍 확인
   - 이벤트 로그에서 모든 이벤트 확인

## 다음 단계

- 추가 노드 및 분기 로직 구현
- 에러 재시도 및 복구 기능
- 트레이스 저장 및 재생 기능
- LangSmith 연동
