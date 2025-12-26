---
sidebar_position: 2
---

# 설치 및 설정

LangGraph 트레이싱을 위한 환경 설정 가이드입니다.

## Python 환경 설정

### Python 버전 요구사항

```bash
# Python 3.11+ 권장
# 3.11 이상에서 async 환경의 RunnableConfig 자동 전파 지원
python --version
```

:::warning Python 3.10 이하 주의사항
Python 3.10 이하에서는 `astream_events()`에서 커스텀 이벤트가 누락될 수 있습니다.
이 경우 `RunnableConfig`를 수동으로 전파해야 합니다.
:::

### 가상환경 생성

```bash
# venv 사용
python -m venv langgraph-env
source langgraph-env/bin/activate  # Linux/Mac
# langgraph-env\Scripts\activate  # Windows

# 또는 conda 사용
conda create -n langgraph python=3.11
conda activate langgraph
```

## 패키지 설치

### 핵심 패키지

```bash
# LangGraph 핵심
pip install langgraph

# LangChain 코어 (콜백 시스템 포함)
pip install langchain-core

# LLM 프로바이더 (필요한 것 선택)
pip install langchain-openai      # OpenAI
pip install langchain-anthropic   # Anthropic
pip install langchain-google-genai # Google
```

### 트레이싱 도구별 설치

```bash
# LangSmith (공식 트레이싱 플랫폼)
pip install langsmith

# Langfuse (오픈소스 대안)
pip install langfuse

# 웹 서버 (커스텀 UI 구축용)
pip install fastapi uvicorn websockets
```

### 전체 의존성 (requirements.txt)

```text
# requirements.txt
langgraph>=0.2.0
langchain-core>=0.3.0
langchain-openai>=0.2.0
langsmith>=0.1.0
fastapi>=0.100.0
uvicorn>=0.30.0
websockets>=12.0
python-dotenv>=1.0.0
```

```bash
pip install -r requirements.txt
```

## 환경 변수 설정

### .env 파일 생성

```bash
# .env
# LLM API Keys
OPENAI_API_KEY=sk-your-openai-key
ANTHROPIC_API_KEY=sk-ant-your-anthropic-key

# LangSmith (선택사항)
LANGCHAIN_TRACING_V2=true
LANGCHAIN_API_KEY=ls-your-langsmith-key
LANGCHAIN_PROJECT=my-langgraph-project

# Langfuse (선택사항)
LANGFUSE_PUBLIC_KEY=pk-lf-your-public-key
LANGFUSE_SECRET_KEY=sk-lf-your-secret-key
LANGFUSE_HOST=https://cloud.langfuse.com
```

### 환경 변수 로드

```python
from dotenv import load_dotenv
import os

load_dotenv()

# 확인
print(f"LangSmith enabled: {os.getenv('LANGCHAIN_TRACING_V2')}")
```

## 프로젝트 구조

권장하는 프로젝트 구조:

```
my-langgraph-project/
├── src/
│   ├── __init__.py
│   ├── graph/
│   │   ├── __init__.py
│   │   ├── nodes.py          # 노드 함수들
│   │   ├── state.py          # 상태 정의
│   │   └── builder.py        # 그래프 빌더
│   ├── tracing/
│   │   ├── __init__.py
│   │   ├── handlers.py       # 커스텀 콜백 핸들러
│   │   ├── events.py         # 이벤트 처리
│   │   └── exporters.py      # 트레이스 내보내기
│   ├── api/
│   │   ├── __init__.py
│   │   ├── main.py           # FastAPI 앱
│   │   ├── routes.py         # API 라우트
│   │   └── websocket.py      # WebSocket 핸들러
│   └── ui/                   # React UI (옵션)
│       └── ...
├── tests/
│   ├── test_graph.py
│   └── test_tracing.py
├── .env
├── .env.example
├── requirements.txt
└── README.md
```

## 설정 검증

설치가 올바르게 되었는지 확인:

```python
# verify_setup.py
import asyncio

def check_imports():
    """필수 패키지 임포트 확인"""
    try:
        import langgraph
        print(f"langgraph: {langgraph.__version__}")
    except ImportError:
        print("langgraph not installed")

    try:
        import langchain_core
        print(f"langchain-core: {langchain_core.__version__}")
    except ImportError:
        print("langchain-core not installed")

    try:
        import langsmith
        print(f"langsmith: {langsmith.__version__}")
    except ImportError:
        print("langsmith not installed (optional)")

def check_env():
    """환경 변수 확인"""
    import os
    from dotenv import load_dotenv
    load_dotenv()

    keys = [
        "OPENAI_API_KEY",
        "LANGCHAIN_TRACING_V2",
        "LANGCHAIN_API_KEY"
    ]

    for key in keys:
        value = os.getenv(key)
        if value:
            # 보안을 위해 일부만 표시
            display = value[:8] + "..." if len(value) > 8 else value
            print(f"{key}: {display}")
        else:
            print(f"{key}: Not set")

async def test_basic_graph():
    """기본 그래프 테스트"""
    from langgraph.graph import StateGraph, START, END
    from typing import TypedDict

    class State(TypedDict):
        value: int

    def add_one(state: State) -> State:
        return {"value": state["value"] + 1}

    graph = StateGraph(State)
    graph.add_node("add", add_one)
    graph.add_edge(START, "add")
    graph.add_edge("add", END)

    app = graph.compile()
    result = await app.ainvoke({"value": 0})

    assert result["value"] == 1, "Graph test failed"
    print("Basic graph test: PASSED")

if __name__ == "__main__":
    print("=== Checking Imports ===")
    check_imports()
    print("\n=== Checking Environment ===")
    check_env()
    print("\n=== Testing Graph ===")
    asyncio.run(test_basic_graph())
    print("\nSetup verification complete!")
```

```bash
$ python verify_setup.py

=== Checking Imports ===
langgraph: 0.2.5
langchain-core: 0.3.1
langsmith: 0.1.50

=== Checking Environment ===
OPENAI_API_KEY: sk-abc12...
LANGCHAIN_TRACING_V2: true
LANGCHAIN_API_KEY: ls-xyz78...

=== Testing Graph ===
Basic graph test: PASSED

Setup verification complete!
```

## 다음 단계

설정이 완료되었다면:

- [빠른 시작](/docs/getting-started/quick-start) - 첫 번째 트레이싱 예제
- [트레이싱 개요](/docs/tracing/overview) - 트레이싱 방법론 학습
