---
sidebar_position: 5
---

# Langfuse 연동

오픈소스 LLM 관찰 플랫폼인 Langfuse를 사용한 트레이싱입니다.

## Langfuse란?

Langfuse는 **오픈소스** LLM 관찰 및 분석 플랫폼입니다:

- 셀프호스팅 또는 클라우드 사용 가능
- LangChain/LangGraph 네이티브 지원
- 비용 추적 및 분석 기능

## 설치

```bash
pip install langfuse
```

## 빠른 설정

### 환경 변수

```bash
# .env
LANGFUSE_PUBLIC_KEY=pk-lf-xxx
LANGFUSE_SECRET_KEY=sk-lf-xxx
LANGFUSE_HOST=https://cloud.langfuse.com  # 또는 셀프호스팅 URL
```

### 콜백 핸들러 사용

```python
from langfuse.callback import CallbackHandler

# Langfuse 핸들러 생성
langfuse_handler = CallbackHandler(
    public_key="pk-lf-xxx",
    secret_key="sk-lf-xxx",
    host="https://cloud.langfuse.com"
)

# LangGraph에 적용
config = {"callbacks": [langfuse_handler]}
result = await graph.ainvoke(input_data, config=config)
```

## 주요 기능

### 트레이스 시각화

Langfuse 대시보드에서:
- 전체 실행 트레이스 확인
- 각 노드/LLM 호출 세부 정보
- 토큰 사용량 및 비용 추적

### 그래프 뷰 (Beta)

LangGraph 실행의 그래프 형태 시각화:
- 노드 실행 순서
- 상태 전이 확인
- 스팬 계층 구조

## LangSmith vs Langfuse

| 특성 | LangSmith | Langfuse |
|------|-----------|----------|
| 유형 | 클라우드 전용 | 오픈소스/클라우드 |
| 셀프호스팅 | X | O |
| 무료 티어 | 5,000 트레이스/월 | 50,000 관찰/월 |
| LangGraph Studio | O | X |
| 비용 추적 | O | O |

## 다음 단계

- [실시간 Web UI](/docs/real-time-ui/overview) - 커스텀 시각화 구현
- [전체 예제](/docs/examples/full-stack) - 완전한 구현 예제
