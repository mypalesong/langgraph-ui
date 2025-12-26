---
sidebar_position: 4
---

# LangSmith 연동

LangChain 공식 관찰 플랫폼인 LangSmith를 사용한 프로덕션 레벨 트레이싱입니다.

## LangSmith란?

LangSmith는 LLM 애플리케이션의 **개발, 테스트, 모니터링**을 위한 통합 플랫폼입니다:

```
┌─────────────────────────────────────────────────────────────────┐
│                         LangSmith                                │
├────────────────┬───────────────┬────────────────┬───────────────┤
│   Tracing      │   Evaluation  │   Playground   │   Datasets    │
│   ──────────   │   ──────────  │   ──────────   │   ──────────  │
│   실행 추적    │   품질 평가   │   프롬프트     │   테스트      │
│   디버깅       │   회귀 테스트 │   실험         │   데이터 관리 │
└────────────────┴───────────────┴────────────────┴───────────────┘
```

## 빠른 설정

### 1. API 키 발급

1. [smith.langchain.com](https://smith.langchain.com)에서 계정 생성
2. Settings → API Keys에서 키 생성

### 2. 환경 변수 설정

```bash
# .env
LANGCHAIN_TRACING_V2=true
LANGCHAIN_API_KEY=lsv2_pt_xxxxx
LANGCHAIN_PROJECT=my-langgraph-project
LANGCHAIN_ENDPOINT=https://api.smith.langchain.com  # 선택사항
```

### 3. 코드 변경 없이 자동 트레이싱

```python
from dotenv import load_dotenv
load_dotenv()

# 환경 변수만 설정하면 자동으로 모든 실행이 트레이싱됨
result = await graph.ainvoke(input_data)
```

## 상세 설정

### 프로그래매틱 설정

```python
import os
from langsmith import Client

# 환경 변수 설정
os.environ["LANGCHAIN_TRACING_V2"] = "true"
os.environ["LANGCHAIN_API_KEY"] = "your-api-key"
os.environ["LANGCHAIN_PROJECT"] = "my-project"

# 또는 Client 직접 사용
client = Client(
    api_key="your-api-key",
    api_url="https://api.smith.langchain.com"
)
```

### 프로젝트별 트레이싱

```python
from langchain_core.tracers import LangChainTracer

# 특정 프로젝트로 트레이싱
tracer = LangChainTracer(project_name="experiment-1")

config = {"callbacks": [tracer]}
result = await graph.ainvoke(input_data, config=config)
```

### 트레이싱 비활성화

```python
# 특정 실행에서 트레이싱 비활성화
from langchain_core.callbacks import tracing_v2_enabled

with tracing_v2_enabled(enabled=False):
    result = await graph.ainvoke(input_data)
```

## 메타데이터 추가

### Run 레벨 메타데이터

```python
config = {
    "metadata": {
        "user_id": "user-123",
        "session_id": "session-456",
        "environment": "production"
    },
    "tags": ["production", "v2"]
}

result = await graph.ainvoke(input_data, config=config)
```

### 노드별 메타데이터

```python
def research_node(state):
    # 이 노드의 메타데이터는 자동으로 포함됨
    return {"results": do_research(state["query"])}

# 노드에 태그 추가
graph.add_node("research", research_node, metadata={"type": "research"})
```

## 트레이스 활용

### 트레이스 검색

```python
from langsmith import Client

client = Client()

# 프로젝트의 최근 트레이스
runs = client.list_runs(
    project_name="my-project",
    execution_order=1,  # root runs only
    limit=10
)

for run in runs:
    print(f"Run: {run.id}")
    print(f"  Status: {run.status}")
    print(f"  Duration: {run.end_time - run.start_time}")
    print(f"  Tokens: {run.total_tokens}")
```

### 에러 트레이스 찾기

```python
# 에러가 발생한 실행 찾기
error_runs = client.list_runs(
    project_name="my-project",
    error=True,
    limit=20
)

for run in error_runs:
    print(f"Error in {run.name}: {run.error}")
```

### 특정 조건으로 필터링

```python
from datetime import datetime, timedelta

# 지난 24시간 내 특정 태그의 실행
yesterday = datetime.now() - timedelta(days=1)

runs = client.list_runs(
    project_name="my-project",
    start_time=yesterday,
    filter='has(tags, "production")'
)
```

## 평가 (Evaluation)

### 데이터셋 생성

```python
# 평가용 데이터셋 생성
dataset = client.create_dataset(
    dataset_name="research-queries",
    description="Research agent evaluation dataset"
)

# 예제 추가
examples = [
    {
        "input": {"query": "Python best practices"},
        "output": {"quality": "high", "sources": 5}
    },
    {
        "input": {"query": "Machine learning basics"},
        "output": {"quality": "high", "sources": 3}
    }
]

for example in examples:
    client.create_example(
        dataset_id=dataset.id,
        inputs=example["input"],
        outputs=example["output"]
    )
```

### 평가 실행

```python
from langsmith.evaluation import evaluate

def accuracy_evaluator(run, example):
    """정확도 평가"""
    predicted = run.outputs.get("results", [])
    expected_count = example.outputs.get("sources", 0)
    return {
        "score": 1.0 if len(predicted) >= expected_count else 0.5,
        "key": "source_count"
    }

# 평가 실행
results = evaluate(
    lambda x: graph.invoke(x),  # 평가할 함수
    data="research-queries",     # 데이터셋 이름
    evaluators=[accuracy_evaluator],
    experiment_prefix="v1"
)
```

## 프로덕션 모범 사례

### 1. 샘플링

```python
import random

# 프로덕션에서 일부만 트레이싱
SAMPLING_RATE = 0.1  # 10%

if random.random() < SAMPLING_RATE:
    config = {"callbacks": [LangChainTracer()]}
else:
    config = {}

result = await graph.ainvoke(input_data, config=config)
```

### 2. 민감한 데이터 마스킹

```python
from langchain_core.callbacks import BaseCallbackHandler

class SanitizingHandler(BaseCallbackHandler):
    """민감한 데이터를 마스킹하는 핸들러"""

    def __init__(self, patterns: list):
        self.patterns = patterns  # 마스킹할 정규식 패턴

    def _sanitize(self, data):
        import re
        text = str(data)
        for pattern in self.patterns:
            text = re.sub(pattern, "[REDACTED]", text)
        return text

    def on_chain_start(self, serialized, inputs, **kwargs):
        # inputs 로깅 전 마스킹
        sanitized = self._sanitize(inputs)
        # LangSmith에 마스킹된 데이터 전송
```

### 3. 비동기 전송

```python
# LangSmith는 기본적으로 비동기로 트레이스 전송
# 애플리케이션 성능에 영향 없음

# 배치 크기 조정 (고급)
os.environ["LANGSMITH_BATCH_SIZE"] = "100"
os.environ["LANGSMITH_TIMEOUT_MS"] = "3000"
```

### 4. 폴백 처리

```python
import os

# LangSmith 연결 실패 시 로컬 폴백
try:
    from langsmith import Client
    client = Client()
    client.read_project(project_name="test")
    LANGSMITH_AVAILABLE = True
except Exception:
    LANGSMITH_AVAILABLE = False
    print("LangSmith unavailable, falling back to local logging")

# 조건부 트레이싱
if LANGSMITH_AVAILABLE:
    os.environ["LANGCHAIN_TRACING_V2"] = "true"
else:
    os.environ["LANGCHAIN_TRACING_V2"] = "false"
```

## LangGraph Studio 연동

LangGraph Studio에서 LangSmith 트레이스를 확인할 수 있습니다:

```bash
# LangGraph 개발 서버 실행
langgraph dev

# Studio에서 자동으로 LangSmith 트레이스 연결
```

## 요금제

| 티어 | 트레이스/월 | 가격 |
|------|-------------|------|
| Free | 5,000 | $0 |
| Plus | 50,000 | $39/월 |
| Enterprise | Unlimited | 문의 |

## 다음 단계

- [Langfuse 연동](/docs/tracing/langfuse) - 오픈소스 대안
- [실시간 Web UI](/docs/real-time-ui/overview) - 커스텀 시각화
