---
sidebar_position: 1
---

# 빠른 시작

5분 안에 LangGraph 에이전트 트레이싱을 시작해봅시다.

## 필수 요구사항

```bash
# Python 3.11+ 권장 (async config 자동 전파를 위해)
python --version

# 필요한 패키지 설치
pip install langgraph langchain-core langchain-openai
```

## 1. 기본 그래프 생성

먼저 간단한 LangGraph 애플리케이션을 만듭니다:

```python
# app.py
from typing import TypedDict, Annotated
from langgraph.graph import StateGraph, START, END
from langchain_openai import ChatOpenAI

# 상태 정의
class AgentState(TypedDict):
    messages: list
    current_step: str

# 노드 함수들
def research_node(state: AgentState) -> AgentState:
    """리서치를 수행하는 노드"""
    return {
        **state,
        "current_step": "research",
        "messages": state["messages"] + ["Research completed"]
    }

def analyze_node(state: AgentState) -> AgentState:
    """분석을 수행하는 노드"""
    return {
        **state,
        "current_step": "analyze",
        "messages": state["messages"] + ["Analysis completed"]
    }

def report_node(state: AgentState) -> AgentState:
    """보고서를 생성하는 노드"""
    return {
        **state,
        "current_step": "report",
        "messages": state["messages"] + ["Report generated"]
    }

# 그래프 구성
def build_graph():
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

app = build_graph()
```

## 2. 기본 트레이싱 추가

콜백 핸들러를 사용해 트레이싱을 추가합니다:

```python
# tracing.py
from langchain_core.callbacks import BaseCallbackHandler
from datetime import datetime
import json

class SimpleTracingHandler(BaseCallbackHandler):
    """간단한 트레이싱 핸들러"""

    def __init__(self):
        self.traces = []
        self.start_time = None

    def on_chain_start(self, serialized, inputs, *, run_id, **kwargs):
        self.start_time = datetime.now()
        trace = {
            "event": "chain_start",
            "run_id": str(run_id),
            "timestamp": self.start_time.isoformat(),
            "inputs": str(inputs)[:200]  # 입력 요약
        }
        self.traces.append(trace)
        print(f"[START] Chain started at {self.start_time}")

    def on_chain_end(self, outputs, *, run_id, **kwargs):
        end_time = datetime.now()
        duration = (end_time - self.start_time).total_seconds() if self.start_time else 0
        trace = {
            "event": "chain_end",
            "run_id": str(run_id),
            "timestamp": end_time.isoformat(),
            "duration_seconds": duration,
            "outputs": str(outputs)[:200]
        }
        self.traces.append(trace)
        print(f"[END] Chain completed in {duration:.2f}s")

    def on_llm_start(self, serialized, prompts, *, run_id, **kwargs):
        trace = {
            "event": "llm_start",
            "run_id": str(run_id),
            "timestamp": datetime.now().isoformat(),
            "model": serialized.get("name", "unknown")
        }
        self.traces.append(trace)
        print(f"[LLM] Starting LLM call...")

    def on_llm_new_token(self, token, *, run_id, **kwargs):
        # 스트리밍 토큰 처리
        print(token, end="", flush=True)

    def on_tool_start(self, serialized, input_str, *, run_id, **kwargs):
        tool_name = serialized.get("name", "unknown")
        trace = {
            "event": "tool_start",
            "run_id": str(run_id),
            "timestamp": datetime.now().isoformat(),
            "tool": tool_name,
            "input": input_str[:100]
        }
        self.traces.append(trace)
        print(f"[TOOL] {tool_name} started")

    def on_tool_end(self, output, *, run_id, **kwargs):
        trace = {
            "event": "tool_end",
            "run_id": str(run_id),
            "timestamp": datetime.now().isoformat(),
            "output": str(output)[:100]
        }
        self.traces.append(trace)
        print(f"[TOOL] Tool completed")

    def get_traces(self):
        return self.traces

    def export_traces(self, filepath):
        with open(filepath, 'w') as f:
            json.dump(self.traces, f, indent=2, ensure_ascii=False)
```

## 3. 트레이싱과 함께 실행

```python
# main.py
import asyncio
from app import app
from tracing import SimpleTracingHandler

async def main():
    # 트레이싱 핸들러 생성
    tracer = SimpleTracingHandler()

    # 설정에 콜백 추가
    config = {"callbacks": [tracer]}

    # 초기 상태
    initial_state = {
        "messages": ["Start task"],
        "current_step": "init"
    }

    # 그래프 실행
    print("=== Agent Execution Started ===\n")
    result = await app.ainvoke(initial_state, config=config)
    print("\n=== Agent Execution Completed ===\n")

    # 결과 출력
    print("Final State:")
    print(f"  Current Step: {result['current_step']}")
    print(f"  Messages: {result['messages']}")

    # 트레이스 저장
    tracer.export_traces("traces.json")
    print("\nTraces exported to traces.json")

if __name__ == "__main__":
    asyncio.run(main())
```

## 4. 실행 결과

```bash
$ python main.py

=== Agent Execution Started ===

[START] Chain started at 2024-01-15T10:30:00
[END] Chain completed in 0.05s

=== Agent Execution Completed ===

Final State:
  Current Step: report
  Messages: ['Start task', 'Research completed', 'Analysis completed', 'Report generated']

Traces exported to traces.json
```

## 5. 스트리밍으로 실시간 트레이싱

더 세밀한 실시간 트레이싱을 위해 `astream_events`를 사용합니다:

```python
# stream_tracing.py
import asyncio
from app import app

async def stream_with_events():
    initial_state = {
        "messages": ["Start task"],
        "current_step": "init"
    }

    print("=== Streaming Events ===\n")

    async for event in app.astream_events(initial_state, version="v2"):
        event_type = event["event"]

        if event_type == "on_chain_start":
            name = event.get("name", "unknown")
            print(f"[Chain Start] {name}")

        elif event_type == "on_chain_end":
            name = event.get("name", "unknown")
            print(f"[Chain End] {name}")

        elif event_type == "on_chain_stream":
            # 상태 업데이트 스트리밍
            chunk = event.get("data", {}).get("chunk", {})
            if chunk:
                print(f"[State Update] {chunk}")

if __name__ == "__main__":
    asyncio.run(stream_with_events())
```

## 다음 단계

- [설치 및 설정](/docs/getting-started/installation) - 상세 설치 가이드
- [트레이싱 개요](/docs/tracing/overview) - 다양한 트레이싱 방법 알아보기
- [LangSmith 연동](/docs/tracing/langsmith) - 프로덕션 레벨 트레이싱
