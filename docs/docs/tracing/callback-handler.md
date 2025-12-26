---
sidebar_position: 2
---

# Callback Handler 상세

LangChain의 콜백 시스템을 활용한 커스텀 트레이싱 핸들러 구현 방법입니다.

## 콜백 시스템 개요

```
┌─────────────────────────────────────────────────────────────────┐
│                    LangGraph Execution                          │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  Graph.ainvoke(input, config={"callbacks": [handler]})          │
│       │                                                          │
│       ├──▶ on_chain_start(serialized, inputs)                   │
│       │                                                          │
│       ├──▶ [Node Execution]                                     │
│       │       ├──▶ on_llm_start(serialized, prompts)            │
│       │       ├──▶ on_llm_new_token(token)  # streaming         │
│       │       ├──▶ on_llm_end(response)                         │
│       │       ├──▶ on_tool_start(serialized, input)             │
│       │       └──▶ on_tool_end(output)                          │
│       │                                                          │
│       └──▶ on_chain_end(outputs)                                │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

## BaseCallbackHandler 메서드

```python
from langchain_core.callbacks import BaseCallbackHandler
from langchain_core.outputs import LLMResult
from typing import Any, Dict, List
from uuid import UUID

class FullTracingHandler(BaseCallbackHandler):
    """모든 콜백 메서드를 구현한 핸들러"""

    # ========== Chain Callbacks ==========

    def on_chain_start(
        self,
        serialized: Dict[str, Any],
        inputs: Dict[str, Any],
        *,
        run_id: UUID,
        parent_run_id: UUID | None = None,
        tags: List[str] | None = None,
        metadata: Dict[str, Any] | None = None,
        **kwargs
    ) -> None:
        """체인 실행 시작"""
        name = serialized.get("name", serialized.get("id", ["Unknown"])[-1])
        print(f"[Chain Start] {name}")
        print(f"  Run ID: {run_id}")
        print(f"  Parent: {parent_run_id}")
        print(f"  Tags: {tags}")

    def on_chain_end(
        self,
        outputs: Dict[str, Any],
        *,
        run_id: UUID,
        **kwargs
    ) -> None:
        """체인 실행 종료"""
        print(f"[Chain End] Run ID: {run_id}")
        print(f"  Outputs: {str(outputs)[:100]}")

    def on_chain_error(
        self,
        error: BaseException,
        *,
        run_id: UUID,
        **kwargs
    ) -> None:
        """체인 실행 오류"""
        print(f"[Chain Error] {error}")

    # ========== LLM Callbacks ==========

    def on_llm_start(
        self,
        serialized: Dict[str, Any],
        prompts: List[str],
        *,
        run_id: UUID,
        **kwargs
    ) -> None:
        """LLM 호출 시작"""
        model = serialized.get("name", "unknown")
        print(f"[LLM Start] Model: {model}")
        print(f"  Prompts: {len(prompts)}")

    def on_llm_new_token(
        self,
        token: str,
        *,
        run_id: UUID,
        **kwargs
    ) -> None:
        """새 토큰 생성 (스트리밍)"""
        print(token, end="", flush=True)

    def on_llm_end(
        self,
        response: LLMResult,
        *,
        run_id: UUID,
        **kwargs
    ) -> None:
        """LLM 호출 종료"""
        generations = response.generations
        token_usage = response.llm_output.get("token_usage", {}) if response.llm_output else {}
        print(f"\n[LLM End] Tokens: {token_usage}")

    def on_llm_error(
        self,
        error: BaseException,
        *,
        run_id: UUID,
        **kwargs
    ) -> None:
        """LLM 호출 오류"""
        print(f"[LLM Error] {error}")

    # ========== Tool Callbacks ==========

    def on_tool_start(
        self,
        serialized: Dict[str, Any],
        input_str: str,
        *,
        run_id: UUID,
        **kwargs
    ) -> None:
        """도구 실행 시작"""
        tool_name = serialized.get("name", "unknown")
        print(f"[Tool Start] {tool_name}")
        print(f"  Input: {input_str[:100]}")

    def on_tool_end(
        self,
        output: Any,
        *,
        run_id: UUID,
        **kwargs
    ) -> None:
        """도구 실행 종료"""
        print(f"[Tool End] Output: {str(output)[:100]}")

    def on_tool_error(
        self,
        error: BaseException,
        *,
        run_id: UUID,
        **kwargs
    ) -> None:
        """도구 실행 오류"""
        print(f"[Tool Error] {error}")

    # ========== Custom Event (LangGraph) ==========

    def on_custom_event(
        self,
        name: str,
        data: Any,
        *,
        run_id: UUID,
        tags: List[str] | None = None,
        metadata: Dict[str, Any] | None = None,
        **kwargs
    ) -> None:
        """커스텀 이벤트"""
        print(f"[Custom Event] {name}: {data}")
```

## 실용적인 트레이싱 핸들러

### 1. 구조화된 로그 핸들러

```python
import json
import logging
from datetime import datetime
from langchain_core.callbacks import BaseCallbackHandler

class StructuredLogHandler(BaseCallbackHandler):
    """JSON 형식의 구조화된 로그를 생성하는 핸들러"""

    def __init__(self, logger_name: str = "langgraph"):
        self.logger = logging.getLogger(logger_name)
        self.runs = {}  # run_id -> start_time

    def _log(self, event: str, data: dict, run_id):
        log_entry = {
            "timestamp": datetime.now().isoformat(),
            "event": event,
            "run_id": str(run_id),
            **data
        }
        self.logger.info(json.dumps(log_entry, ensure_ascii=False))

    def on_chain_start(self, serialized, inputs, *, run_id, **kwargs):
        self.runs[run_id] = datetime.now()
        self._log("chain_start", {
            "name": serialized.get("name", "unknown"),
            "inputs_keys": list(inputs.keys()) if isinstance(inputs, dict) else None
        }, run_id)

    def on_chain_end(self, outputs, *, run_id, **kwargs):
        start_time = self.runs.pop(run_id, None)
        duration = (datetime.now() - start_time).total_seconds() if start_time else None
        self._log("chain_end", {
            "duration_seconds": duration,
            "outputs_keys": list(outputs.keys()) if isinstance(outputs, dict) else None
        }, run_id)

    def on_llm_start(self, serialized, prompts, *, run_id, **kwargs):
        self.runs[run_id] = datetime.now()
        self._log("llm_start", {
            "model": serialized.get("name", "unknown"),
            "prompt_count": len(prompts)
        }, run_id)

    def on_llm_end(self, response, *, run_id, **kwargs):
        start_time = self.runs.pop(run_id, None)
        duration = (datetime.now() - start_time).total_seconds() if start_time else None
        token_usage = response.llm_output.get("token_usage", {}) if response.llm_output else {}
        self._log("llm_end", {
            "duration_seconds": duration,
            "token_usage": token_usage
        }, run_id)
```

### 2. 메트릭 수집 핸들러

```python
from collections import defaultdict
from dataclasses import dataclass, field
from typing import Dict, List
from langchain_core.callbacks import BaseCallbackHandler

@dataclass
class ExecutionMetrics:
    """실행 메트릭 데이터"""
    total_chains: int = 0
    total_llm_calls: int = 0
    total_tool_calls: int = 0
    total_tokens: int = 0
    total_duration_seconds: float = 0.0
    errors: List[str] = field(default_factory=list)
    node_durations: Dict[str, List[float]] = field(default_factory=lambda: defaultdict(list))

class MetricsHandler(BaseCallbackHandler):
    """메트릭을 수집하는 핸들러"""

    def __init__(self):
        self.metrics = ExecutionMetrics()
        self.runs = {}

    def on_chain_start(self, serialized, inputs, *, run_id, **kwargs):
        from datetime import datetime
        self.runs[run_id] = {
            "start": datetime.now(),
            "name": serialized.get("name", "unknown")
        }
        self.metrics.total_chains += 1

    def on_chain_end(self, outputs, *, run_id, **kwargs):
        from datetime import datetime
        if run_id in self.runs:
            run_info = self.runs.pop(run_id)
            duration = (datetime.now() - run_info["start"]).total_seconds()
            self.metrics.total_duration_seconds += duration
            self.metrics.node_durations[run_info["name"]].append(duration)

    def on_llm_end(self, response, *, run_id, **kwargs):
        self.metrics.total_llm_calls += 1
        if response.llm_output:
            usage = response.llm_output.get("token_usage", {})
            self.metrics.total_tokens += usage.get("total_tokens", 0)

    def on_tool_end(self, output, *, run_id, **kwargs):
        self.metrics.total_tool_calls += 1

    def on_chain_error(self, error, *, run_id, **kwargs):
        self.metrics.errors.append(str(error))

    def get_summary(self) -> dict:
        """메트릭 요약 반환"""
        avg_durations = {
            name: sum(times) / len(times)
            for name, times in self.metrics.node_durations.items()
        }
        return {
            "total_chains": self.metrics.total_chains,
            "total_llm_calls": self.metrics.total_llm_calls,
            "total_tool_calls": self.metrics.total_tool_calls,
            "total_tokens": self.metrics.total_tokens,
            "total_duration": self.metrics.total_duration_seconds,
            "error_count": len(self.metrics.errors),
            "average_node_durations": avg_durations
        }
```

### 3. 실시간 UI 전송 핸들러

```python
import asyncio
from langchain_core.callbacks import AsyncCallbackHandler

class WebSocketHandler(AsyncCallbackHandler):
    """WebSocket으로 실시간 이벤트를 전송하는 비동기 핸들러"""

    def __init__(self, websocket):
        self.ws = websocket
        self.current_node = None

    async def _send(self, event_type: str, data: dict):
        try:
            await self.ws.send_json({
                "type": event_type,
                "timestamp": datetime.now().isoformat(),
                **data
            })
        except Exception as e:
            print(f"WebSocket send error: {e}")

    async def on_chain_start(self, serialized, inputs, *, run_id, **kwargs):
        name = serialized.get("name", "unknown")
        self.current_node = name
        await self._send("node_start", {
            "node": name,
            "run_id": str(run_id)
        })

    async def on_chain_end(self, outputs, *, run_id, **kwargs):
        await self._send("node_end", {
            "node": self.current_node,
            "run_id": str(run_id),
            "status": "success"
        })

    async def on_llm_new_token(self, token, *, run_id, **kwargs):
        await self._send("token", {
            "token": token,
            "run_id": str(run_id)
        })

    async def on_tool_start(self, serialized, input_str, *, run_id, **kwargs):
        await self._send("tool_start", {
            "tool": serialized.get("name"),
            "input": input_str[:200]
        })

    async def on_chain_error(self, error, *, run_id, **kwargs):
        await self._send("error", {
            "node": self.current_node,
            "error": str(error)
        })
```

## 복수 핸들러 사용

여러 핸들러를 동시에 사용할 수 있습니다:

```python
# 여러 핸들러 조합
handlers = [
    StructuredLogHandler(),      # 로깅
    MetricsHandler(),            # 메트릭 수집
    WebSocketHandler(websocket)  # UI 전송
]

config = {"callbacks": handlers}
result = await graph.ainvoke(input_data, config=config)
```

## 커스텀 이벤트 발생

노드 내에서 커스텀 이벤트를 발생시킬 수 있습니다:

```python
from langchain_core.callbacks.manager import (
    adispatch_custom_event,
    dispatch_custom_event
)

async def research_node(state):
    # 비동기 커스텀 이벤트
    await adispatch_custom_event(
        "research_progress",
        {"step": "fetching", "progress": 0.3}
    )

    results = await fetch_data(state["query"])

    await adispatch_custom_event(
        "research_progress",
        {"step": "complete", "progress": 1.0, "count": len(results)}
    )

    return {"results": results}
```

## 다음 단계

- [astream_events 상세](/docs/tracing/astream-events) - 이벤트 스트리밍
- [실시간 Web UI](/docs/real-time-ui/overview) - WebSocket 연동
