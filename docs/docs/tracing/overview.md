---
sidebar_position: 1
---

# 트레이싱 개요

LangGraph 에이전트의 실행 과정을 추적하는 다양한 방법을 비교합니다.

## 트레이싱이란?

트레이싱은 에이전트의 **실행 흐름을 기록하고 분석**하는 것입니다:

```
┌─────────────────────────────────────────────────────────────────┐
│                        Agent Execution                          │
├─────────────────────────────────────────────────────────────────┤
│  t=0ms    [START] ─────────────────────────────────────────────│
│  t=50ms   [Node: research] Input: {...} ──────────────────────│
│  t=200ms  [LLM Call] Model: gpt-4, Tokens: 150 ───────────────│
│  t=1500ms [Node: research] Output: {...} ─────────────────────│
│  t=1550ms [Node: analyze] Input: {...} ───────────────────────│
│  t=2000ms [Tool: calculator] Input: "2+2" ────────────────────│
│  t=2010ms [Tool: calculator] Output: "4" ─────────────────────│
│  t=3000ms [END] Total: 3000ms ────────────────────────────────│
└─────────────────────────────────────────────────────────────────┘
```

## 트레이싱 방법 비교

| 방법 | 복잡도 | 실시간 | 커스터마이징 | 비용 |
|------|--------|--------|--------------|------|
| **Callback Handler** | 낮음 | O | 높음 | 무료 |
| **astream_events** | 중간 | O | 중간 | 무료 |
| **Stream Writer** | 중간 | O | 높음 | 무료 |
| **LangSmith** | 낮음 | O | 낮음 | 유료 |
| **Langfuse** | 낮음 | O | 중간 | 무료/유료 |

## 1. Callback Handler 방식

LangChain의 콜백 시스템을 활용한 방법입니다.

### 장점
- 가장 유연한 커스터마이징
- 모든 이벤트에 대한 세밀한 제어
- 외부 의존성 없음

### 단점
- 직접 구현해야 함
- 이벤트 타입별 핸들러 필요

```python
from langchain_core.callbacks import BaseCallbackHandler

class CustomTracingHandler(BaseCallbackHandler):
    """사용자 정의 트레이싱 핸들러"""

    def on_chain_start(self, serialized, inputs, **kwargs):
        # 체인 시작 시 처리
        pass

    def on_chain_end(self, outputs, **kwargs):
        # 체인 종료 시 처리
        pass

    def on_llm_start(self, serialized, prompts, **kwargs):
        # LLM 호출 시작 시 처리
        pass

    def on_llm_new_token(self, token, **kwargs):
        # 새 토큰 생성 시 처리 (스트리밍)
        pass

    def on_tool_start(self, serialized, input_str, **kwargs):
        # 도구 실행 시작 시 처리
        pass

    def on_tool_end(self, output, **kwargs):
        # 도구 실행 종료 시 처리
        pass

# 사용
config = {"callbacks": [CustomTracingHandler()]}
result = await graph.ainvoke(input_data, config=config)
```

## 2. astream_events 방식

LangGraph의 이벤트 스트리밍 API를 사용합니다.

### 장점
- 구조화된 이벤트 형식
- 비동기 스트리밍 지원
- 실시간 처리에 최적화

### 단점
- v2 버전 필수
- Python 3.11+ 권장

```python
async def stream_events(graph, input_data):
    async for event in graph.astream_events(input_data, version="v2"):
        event_type = event["event"]
        event_name = event.get("name", "")
        event_data = event.get("data", {})

        if event_type == "on_chain_start":
            print(f"[Chain Start] {event_name}")

        elif event_type == "on_chain_stream":
            chunk = event_data.get("chunk", {})
            print(f"[Update] {chunk}")

        elif event_type == "on_chat_model_stream":
            content = event_data.get("chunk", {}).content
            print(content, end="", flush=True)

        elif event_type == "on_custom_event":
            # 커스텀 이벤트 처리
            custom_data = event_data
            print(f"[Custom] {custom_data}")
```

## 3. Stream Writer 방식

LangGraph 0.2+에서 지원하는 커스텀 스트림 데이터 방식입니다.

### 장점
- 노드 내부에서 직접 데이터 전송
- 진행 상황 알림에 최적
- 유연한 데이터 형식

### 단점
- LangGraph 0.2+ 필요
- stream_mode 설정 필요

```python
from langgraph.config import get_stream_writer

def research_node(state):
    writer = get_stream_writer()

    # 진행 상황 알림
    writer({"progress": "Starting research..."})

    # 작업 수행
    results = perform_research(state["query"])

    writer({"progress": "Research completed", "count": len(results)})

    return {"research_results": results}

# 스트림 모드로 실행
async for chunk in graph.astream(
    input_data,
    stream_mode=["updates", "custom"]
):
    mode, data = chunk
    if mode == "custom":
        print(f"Progress: {data}")
```

## 4. LangSmith 연동

LangChain 공식 관찰 플랫폼입니다.

### 장점
- 원클릭 설정
- 풍부한 시각화
- 평가 및 데이터셋 관리

### 단점
- 유료 (무료 티어 제한)
- 외부 서비스 의존

```python
import os

# 환경 변수 설정만으로 활성화
os.environ["LANGCHAIN_TRACING_V2"] = "true"
os.environ["LANGCHAIN_API_KEY"] = "your-api-key"
os.environ["LANGCHAIN_PROJECT"] = "my-project"

# 자동으로 모든 실행이 트레이싱됨
result = await graph.ainvoke(input_data)
```

## 5. Langfuse 연동

오픈소스 LLM 관찰 플랫폼입니다.

### 장점
- 셀프호스팅 가능
- 오픈소스
- LangChain 네이티브 지원

### 단점
- 초기 설정 필요
- LangSmith보다 적은 기능

```python
from langfuse.callback import CallbackHandler

langfuse_handler = CallbackHandler(
    public_key="pk-...",
    secret_key="sk-...",
    host="https://cloud.langfuse.com"
)

config = {"callbacks": [langfuse_handler]}
result = await graph.ainvoke(input_data, config=config)
```

## 선택 가이드

### 개발/디버깅 용도
→ **Callback Handler** 또는 **astream_events**

```python
# 간단한 디버깅용 핸들러
class DebugHandler(BaseCallbackHandler):
    def on_chain_start(self, serialized, inputs, **kwargs):
        print(f"DEBUG: {serialized.get('name')} started with {inputs}")
```

### 프로덕션 모니터링
→ **LangSmith** 또는 **Langfuse**

```python
# 프로덕션에서는 환경 변수로 설정
# LANGCHAIN_TRACING_V2=true
```

### 커스텀 Web UI 연동
→ **Callback Handler** + **WebSocket**

```python
class WebSocketTracingHandler(BaseCallbackHandler):
    def __init__(self, websocket):
        self.ws = websocket

    async def on_chain_start(self, serialized, inputs, **kwargs):
        await self.ws.send_json({
            "event": "chain_start",
            "name": serialized.get("name"),
            "inputs": inputs
        })
```

## 다음 단계

- [Callback Handler 상세](/docs/tracing/callback-handler) - 커스텀 핸들러 구현
- [astream_events 상세](/docs/tracing/astream-events) - 이벤트 스트리밍 활용
- [LangSmith 연동](/docs/tracing/langsmith) - 프로덕션 트레이싱
