---
sidebar_position: 1
---

# LangGraph Agent Tracing Guide

LangGraph 에이전트의 동작 과정을 **실시간으로 트레이싱**하고, **Web UI**를 통해 진행 상황을 시각화하는 방법을 안내합니다.

## 이 가이드에서 다루는 내용

```
┌─────────────────────────────────────────────────────────────────┐
│                    LangGraph Application                         │
│  ┌──────────┐   ┌──────────┐   ┌──────────┐   ┌──────────┐     │
│  │  Agent   │──▶│   Tool   │──▶│   LLM    │──▶│  Result  │     │
│  └──────────┘   └──────────┘   └──────────┘   └──────────┘     │
│       │              │              │              │            │
│       ▼              ▼              ▼              ▼            │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │              Tracing & Callback System                   │   │
│  │  (astream_events / Custom Callbacks / Stream Writer)     │   │
│  └─────────────────────────────────────────────────────────────┘   │
│                              │                                   │
└──────────────────────────────│───────────────────────────────────┘
                               ▼
                    ┌──────────────────┐
                    │   WebSocket /    │
                    │   SSE Stream     │
                    └────────┬─────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                       Web UI (React)                             │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │  Flow Graph  │  │  State View  │  │  Token Stream │          │
│  └──────────────┘  └──────────────┘  └──────────────┘          │
└─────────────────────────────────────────────────────────────────┘
```

## 주요 목표

1. **Agent 동작 추적**: 노드 실행, 상태 변화, 도구 호출을 실시간으로 모니터링
2. **디버깅 지원**: 각 단계의 입출력을 기록하고 오류 발생 시 원인 파악
3. **실시간 시각화**: WebSocket/SSE를 통해 Web UI에 진행 상황 동기화
4. **사용자 경험 향상**: 에이전트가 무엇을 하고 있는지 투명하게 표시

## 활용 가능한 도구들

| 도구 | 설명 | 사용 사례 |
|------|------|----------|
| **LangSmith** | LangChain 공식 관찰 플랫폼 | 프로덕션 모니터링, 평가 |
| **LangGraph Studio** | 에이전트 전용 IDE | 개발/디버깅 시 시각화 |
| **Langfuse** | 오픈소스 LLM 관찰 도구 | 셀프호스팅 트레이싱 |
| **Custom Implementation** | 직접 구현 | 완전한 커스터마이징 |

## 빠른 시작

가장 기본적인 트레이싱 예제:

```python
from langgraph.graph import StateGraph
from langchain_core.callbacks import BaseCallbackHandler

class TracingHandler(BaseCallbackHandler):
    def on_chain_start(self, serialized, inputs, **kwargs):
        print(f"Chain started: {inputs}")

    def on_chain_end(self, outputs, **kwargs):
        print(f"Chain ended: {outputs}")

    def on_llm_new_token(self, token, **kwargs):
        print(f"Token: {token}", end="", flush=True)

# 그래프 실행 시 콜백 적용
config = {"callbacks": [TracingHandler()]}
result = await graph.ainvoke(input_data, config=config)
```

## 다음 단계

- [빠른 시작](/docs/getting-started/quick-start) - 5분 안에 트레이싱 설정하기
- [트레이싱 방법](/docs/tracing/overview) - 다양한 트레이싱 방법 비교
- [실시간 Web UI](/docs/real-time-ui/overview) - React로 실시간 시각화 구현
- [아키텍처 가이드](/docs/architecture/overview) - 전체 시스템 설계 방법
