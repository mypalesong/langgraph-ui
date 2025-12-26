---
sidebar_position: 3
---

# astream_events 상세

LangGraph의 `astream_events` API를 활용한 세밀한 이벤트 스트리밍 방법입니다.

## astream_events란?

`astream_events`는 그래프 실행 중 발생하는 **모든 이벤트를 스트리밍**하는 API입니다:

```python
async for event in graph.astream_events(input_data, version="v2"):
    print(event)
```

## 이벤트 구조

각 이벤트는 다음 구조를 가집니다:

```python
{
    "event": str,           # 이벤트 타입
    "name": str,            # 컴포넌트 이름
    "run_id": str,          # 실행 ID
    "parent_ids": list,     # 부모 실행 ID 목록
    "tags": list,           # 태그
    "metadata": dict,       # 메타데이터
    "data": dict            # 이벤트 데이터
}
```

## 주요 이벤트 타입

### Chain 이벤트

```python
# 체인 시작
{
    "event": "on_chain_start",
    "name": "research_node",
    "data": {"input": {...}}
}

# 체인 스트림 (상태 업데이트)
{
    "event": "on_chain_stream",
    "name": "LangGraph",
    "data": {"chunk": {"messages": [...]}}
}

# 체인 종료
{
    "event": "on_chain_end",
    "name": "research_node",
    "data": {"output": {...}}
}
```

### LLM 이벤트

```python
# LLM 호출 시작
{
    "event": "on_chat_model_start",
    "name": "ChatOpenAI",
    "data": {"input": {"messages": [...]}}
}

# 토큰 스트리밍
{
    "event": "on_chat_model_stream",
    "name": "ChatOpenAI",
    "data": {"chunk": AIMessageChunk(content="Hello")}
}

# LLM 호출 종료
{
    "event": "on_chat_model_end",
    "name": "ChatOpenAI",
    "data": {"output": AIMessage(...)}
}
```

### Tool 이벤트

```python
# 도구 시작
{
    "event": "on_tool_start",
    "name": "calculator",
    "data": {"input": {"expression": "2+2"}}
}

# 도구 종료
{
    "event": "on_tool_end",
    "name": "calculator",
    "data": {"output": "4"}
}
```

### Custom 이벤트

```python
# 커스텀 이벤트 (adispatch_custom_event로 발생)
{
    "event": "on_custom_event",
    "name": "progress_update",
    "data": {"step": "analyzing", "progress": 0.5}
}
```

## 이벤트 필터링

### 이벤트 타입으로 필터링

```python
async def process_events(graph, input_data):
    """이벤트를 타입별로 처리"""

    async for event in graph.astream_events(input_data, version="v2"):
        event_type = event["event"]

        # 노드 실행 추적
        if event_type == "on_chain_start":
            if event.get("metadata", {}).get("langgraph_node"):
                node_name = event["name"]
                print(f"[Node Start] {node_name}")

        elif event_type == "on_chain_end":
            if event.get("metadata", {}).get("langgraph_node"):
                node_name = event["name"]
                print(f"[Node End] {node_name}")

        # LLM 토큰 스트리밍
        elif event_type == "on_chat_model_stream":
            chunk = event["data"].get("chunk")
            if chunk and hasattr(chunk, "content"):
                print(chunk.content, end="", flush=True)

        # 도구 호출
        elif event_type == "on_tool_start":
            tool_name = event["name"]
            print(f"\n[Tool] {tool_name}")
```

### include_names로 필터링

특정 이름의 컴포넌트만 추적:

```python
async for event in graph.astream_events(
    input_data,
    version="v2",
    include_names=["ChatOpenAI", "research_node"]
):
    print(event)
```

### include_types로 필터링

특정 타입의 이벤트만 추적:

```python
async for event in graph.astream_events(
    input_data,
    version="v2",
    include_types=["on_chat_model_stream", "on_tool_end"]
):
    print(event)
```

### include_tags로 필터링

태그로 필터링:

```python
# 노드에 태그 추가
@graph.add_node(tags=["important"])
def important_node(state):
    return state

# 태그로 필터링
async for event in graph.astream_events(
    input_data,
    version="v2",
    include_tags=["important"]
):
    print(event)
```

## 실용적인 이벤트 처리

### 1. 노드 실행 타임라인

```python
from datetime import datetime

async def build_timeline(graph, input_data):
    """노드 실행 타임라인 생성"""
    timeline = []
    node_starts = {}

    async for event in graph.astream_events(input_data, version="v2"):
        event_type = event["event"]
        run_id = event.get("run_id", "")

        # 노드 시작 감지
        if event_type == "on_chain_start":
            metadata = event.get("metadata", {})
            if metadata.get("langgraph_node"):
                node_name = event["name"]
                node_starts[run_id] = {
                    "name": node_name,
                    "start": datetime.now()
                }
                timeline.append({
                    "type": "start",
                    "node": node_name,
                    "time": datetime.now().isoformat()
                })

        # 노드 종료 감지
        elif event_type == "on_chain_end":
            if run_id in node_starts:
                node_info = node_starts.pop(run_id)
                duration = (datetime.now() - node_info["start"]).total_seconds()
                timeline.append({
                    "type": "end",
                    "node": node_info["name"],
                    "time": datetime.now().isoformat(),
                    "duration_seconds": duration
                })

    return timeline
```

### 2. 토큰별 스트리밍

```python
async def stream_tokens(graph, input_data, on_token):
    """토큰을 하나씩 스트리밍"""

    async for event in graph.astream_events(input_data, version="v2"):
        if event["event"] == "on_chat_model_stream":
            chunk = event["data"].get("chunk")
            if chunk:
                content = getattr(chunk, "content", "")
                if content:
                    await on_token(content)

# 사용 예시
async def print_token(token):
    print(token, end="", flush=True)

await stream_tokens(graph, {"query": "Hello"}, print_token)
```

### 3. 진행 상황 추적

```python
async def track_progress(graph, input_data):
    """그래프 실행 진행 상황 추적"""
    nodes_completed = []
    total_nodes = 3  # 예상 노드 수

    async for event in graph.astream_events(input_data, version="v2"):
        if event["event"] == "on_chain_end":
            metadata = event.get("metadata", {})
            if metadata.get("langgraph_node"):
                node_name = event["name"]
                nodes_completed.append(node_name)
                progress = len(nodes_completed) / total_nodes * 100
                print(f"Progress: {progress:.0f}% - Completed: {node_name}")

    return nodes_completed
```

### 4. 에러 수집

```python
async def collect_errors(graph, input_data):
    """실행 중 발생한 에러 수집"""
    errors = []

    try:
        async for event in graph.astream_events(input_data, version="v2"):
            # 일반 에러 이벤트
            if event["event"].endswith("_error"):
                errors.append({
                    "type": event["event"],
                    "name": event["name"],
                    "error": str(event["data"].get("error", "Unknown"))
                })
    except Exception as e:
        errors.append({
            "type": "stream_error",
            "error": str(e)
        })

    return errors
```

## WebSocket과 연동

```python
from fastapi import FastAPI, WebSocket
import asyncio

app = FastAPI()

@app.websocket("/ws/stream")
async def websocket_stream(websocket: WebSocket):
    await websocket.accept()

    try:
        # 클라이언트로부터 입력 받기
        data = await websocket.receive_json()
        input_data = data.get("input", {})

        # 이벤트 스트리밍
        async for event in graph.astream_events(input_data, version="v2"):
            event_type = event["event"]

            # 노드 이벤트
            if event_type == "on_chain_start":
                metadata = event.get("metadata", {})
                if metadata.get("langgraph_node"):
                    await websocket.send_json({
                        "type": "node_start",
                        "node": event["name"]
                    })

            # 토큰 스트리밍
            elif event_type == "on_chat_model_stream":
                chunk = event["data"].get("chunk")
                if chunk and hasattr(chunk, "content") and chunk.content:
                    await websocket.send_json({
                        "type": "token",
                        "content": chunk.content
                    })

            # 커스텀 이벤트
            elif event_type == "on_custom_event":
                await websocket.send_json({
                    "type": "custom",
                    "name": event["name"],
                    "data": event["data"]
                })

        # 완료 알림
        await websocket.send_json({"type": "complete"})

    except Exception as e:
        await websocket.send_json({
            "type": "error",
            "message": str(e)
        })
    finally:
        await websocket.close()
```

## 주의사항

### Python 버전

```python
# Python 3.10 이하에서는 config 수동 전파 필요
from langchain_core.runnables import RunnableConfig

async def my_node(state, config: RunnableConfig):
    # config를 명시적으로 전달
    result = await some_runnable.ainvoke(input, config=config)
    return result
```

### 버전 명시

```python
# 반드시 version="v2" 사용
async for event in graph.astream_events(input_data, version="v2"):
    # v2에서만 커스텀 이벤트 지원
    pass
```

## 다음 단계

- [LangSmith 연동](/docs/tracing/langsmith) - 프로덕션 트레이싱
- [실시간 Web UI](/docs/real-time-ui/overview) - React UI 구현
