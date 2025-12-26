---
sidebar_position: 4
---

# React 컴포넌트

LangGraph 에이전트 실행을 시각화하기 위한 React 컴포넌트 구현입니다.

## 컴포넌트 구조

```
src/
├── components/
│   ├── GraphFlow/
│   │   ├── GraphFlow.tsx
│   │   ├── GraphFlow.css
│   │   └── index.ts
│   ├── TokenStream/
│   │   ├── TokenStream.tsx
│   │   ├── TokenStream.css
│   │   └── index.ts
│   ├── StatePanel/
│   │   ├── StatePanel.tsx
│   │   └── index.ts
│   ├── EventLog/
│   │   ├── EventLog.tsx
│   │   └── index.ts
│   └── ProgressBar/
│       ├── ProgressBar.tsx
│       └── index.ts
├── hooks/
│   ├── useWebSocket.ts
│   └── useSSE.ts
└── types/
    └── agent.ts
```

## 타입 정의

```typescript
// src/types/agent.ts
export interface AgentEvent {
  type: 'started' | 'node_start' | 'node_end' | 'token' |
        'state_update' | 'tool_start' | 'tool_end' |
        'custom' | 'completed' | 'error' | 'unknown';
  timestamp: string;
  node?: string;
  token?: string;
  state?: Record<string, unknown>;
  tool?: string;
  input?: string;
  output?: string;
  name?: string;
  data?: unknown;
  message?: string;
}

export interface GraphNode {
  id: string;
  label: string;
  status: 'pending' | 'active' | 'completed' | 'error';
}

export interface GraphEdge {
  source: string;
  target: string;
}
```

## GraphFlow 컴포넌트

노드 실행 흐름을 시각화합니다.

```typescript
// src/components/GraphFlow/GraphFlow.tsx
import React from 'react';
import './GraphFlow.css';

interface GraphFlowProps {
  nodes: string[];
  activeNode: string | null;
  completedNodes: string[];
  errorNode?: string | null;
}

export function GraphFlow({
  nodes,
  activeNode,
  completedNodes,
  errorNode
}: GraphFlowProps) {
  const getNodeStatus = (node: string) => {
    if (errorNode === node) return 'error';
    if (activeNode === node) return 'active';
    if (completedNodes.includes(node)) return 'completed';
    return 'pending';
  };

  return (
    <div className="graph-flow">
      <div className="graph-container">
        {/* 시작 노드 */}
        <div className="node start-node">
          <div className="node-icon">▶</div>
          <span>START</span>
        </div>

        <div className="edge">→</div>

        {/* 메인 노드들 */}
        {nodes.map((node, index) => (
          <React.Fragment key={node}>
            <div className={`node ${getNodeStatus(node)}`}>
              <div className="node-status-indicator">
                {getNodeStatus(node) === 'active' && (
                  <div className="spinner" />
                )}
                {getNodeStatus(node) === 'completed' && '✓'}
                {getNodeStatus(node) === 'error' && '✗'}
              </div>
              <span className="node-label">{node}</span>
            </div>
            {index < nodes.length - 1 && <div className="edge">→</div>}
          </React.Fragment>
        ))}

        <div className="edge">→</div>

        {/* 종료 노드 */}
        <div className={`node end-node ${
          completedNodes.length === nodes.length ? 'completed' : ''
        }`}>
          <div className="node-icon">■</div>
          <span>END</span>
        </div>
      </div>

      {/* 범례 */}
      <div className="legend">
        <div className="legend-item">
          <div className="legend-dot pending" />
          <span>Pending</span>
        </div>
        <div className="legend-item">
          <div className="legend-dot active" />
          <span>Active</span>
        </div>
        <div className="legend-item">
          <div className="legend-dot completed" />
          <span>Completed</span>
        </div>
      </div>
    </div>
  );
}
```

```css
/* src/components/GraphFlow/GraphFlow.css */
.graph-flow {
  padding: 20px;
  background: #f8f9fa;
  border-radius: 12px;
}

.graph-container {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  flex-wrap: wrap;
}

.node {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 16px 24px;
  background: white;
  border: 2px solid #dee2e6;
  border-radius: 12px;
  transition: all 0.3s ease;
  min-width: 100px;
}

.node.pending {
  border-color: #dee2e6;
  opacity: 0.7;
}

.node.active {
  border-color: #0d6efd;
  background: #e7f1ff;
  box-shadow: 0 0 0 4px rgba(13, 110, 253, 0.2);
  animation: pulse 2s infinite;
}

.node.completed {
  border-color: #198754;
  background: #d1e7dd;
}

.node.error {
  border-color: #dc3545;
  background: #f8d7da;
}

.node-status-indicator {
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
}

.spinner {
  width: 20px;
  height: 20px;
  border: 2px solid #0d6efd;
  border-top-color: transparent;
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

.node-label {
  font-weight: 500;
  text-transform: capitalize;
}

.start-node, .end-node {
  padding: 12px 16px;
  min-width: 80px;
}

.node-icon {
  font-size: 12px;
}

.edge {
  color: #6c757d;
  font-size: 20px;
  font-weight: bold;
}

.legend {
  display: flex;
  justify-content: center;
  gap: 24px;
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid #dee2e6;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: #6c757d;
}

.legend-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
}

.legend-dot.pending { background: #dee2e6; }
.legend-dot.active { background: #0d6efd; }
.legend-dot.completed { background: #198754; }

@keyframes pulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.02); }
}

@keyframes spin {
  to { transform: rotate(360deg); }
}
```

## TokenStream 컴포넌트

LLM 출력을 실시간으로 표시합니다.

```typescript
// src/components/TokenStream/TokenStream.tsx
import React, { useRef, useEffect, useState } from 'react';
import './TokenStream.css';

interface TokenStreamProps {
  tokens: string[];
  isStreaming?: boolean;
}

export function TokenStream({ tokens, isStreaming = false }: TokenStreamProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [autoScroll, setAutoScroll] = useState(true);

  // 자동 스크롤
  useEffect(() => {
    if (autoScroll && containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [tokens, autoScroll]);

  // 스크롤 이벤트 감지
  const handleScroll = () => {
    if (!containerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = containerRef.current;
    const isAtBottom = scrollHeight - scrollTop - clientHeight < 50;
    setAutoScroll(isAtBottom);
  };

  const content = tokens.join('');

  return (
    <div className="token-stream-container">
      <div className="token-stream-header">
        <h3>LLM Output</h3>
        {isStreaming && <span className="streaming-indicator">Streaming...</span>}
      </div>

      <div
        ref={containerRef}
        className="token-stream-content"
        onScroll={handleScroll}
      >
        {content || <span className="placeholder">Waiting for output...</span>}
        {isStreaming && <span className="cursor">█</span>}
      </div>

      {!autoScroll && (
        <button
          className="scroll-to-bottom"
          onClick={() => {
            setAutoScroll(true);
            if (containerRef.current) {
              containerRef.current.scrollTop = containerRef.current.scrollHeight;
            }
          }}
        >
          ↓ Scroll to bottom
        </button>
      )}

      <div className="token-stream-footer">
        <span>{tokens.length} tokens</span>
        <span>{content.length} characters</span>
      </div>
    </div>
  );
}
```

```css
/* src/components/TokenStream/TokenStream.css */
.token-stream-container {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: #1e1e1e;
  border-radius: 8px;
  overflow: hidden;
}

.token-stream-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  background: #2d2d2d;
  border-bottom: 1px solid #3d3d3d;
}

.token-stream-header h3 {
  margin: 0;
  color: #e0e0e0;
  font-size: 14px;
}

.streaming-indicator {
  color: #4fc3f7;
  font-size: 12px;
  animation: blink 1s infinite;
}

.token-stream-content {
  flex: 1;
  padding: 16px;
  color: #d4d4d4;
  font-family: 'Fira Code', 'Consolas', monospace;
  font-size: 14px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
  overflow-y: auto;
  min-height: 200px;
  max-height: 400px;
}

.placeholder {
  color: #666;
  font-style: italic;
}

.cursor {
  color: #4fc3f7;
  animation: blink 1s step-end infinite;
}

.scroll-to-bottom {
  position: absolute;
  bottom: 50px;
  right: 20px;
  padding: 8px 16px;
  background: rgba(79, 195, 247, 0.9);
  color: white;
  border: none;
  border-radius: 20px;
  cursor: pointer;
  font-size: 12px;
}

.token-stream-footer {
  display: flex;
  justify-content: space-between;
  padding: 8px 16px;
  background: #2d2d2d;
  border-top: 1px solid #3d3d3d;
  font-size: 11px;
  color: #888;
}

@keyframes blink {
  50% { opacity: 0; }
}
```

## StatePanel 컴포넌트

현재 그래프 상태를 표시합니다.

```typescript
// src/components/StatePanel/StatePanel.tsx
import React, { useState } from 'react';
import './StatePanel.css';

interface StatePanelProps {
  state: Record<string, unknown>;
  previousState?: Record<string, unknown>;
}

export function StatePanel({ state, previousState }: StatePanelProps) {
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());

  const toggleExpand = (key: string) => {
    const newExpanded = new Set(expandedKeys);
    if (newExpanded.has(key)) {
      newExpanded.delete(key);
    } else {
      newExpanded.add(key);
    }
    setExpandedKeys(newExpanded);
  };

  const hasChanged = (key: string): boolean => {
    if (!previousState) return false;
    return JSON.stringify(state[key]) !== JSON.stringify(previousState[key]);
  };

  const renderValue = (value: unknown, key: string, depth = 0): React.ReactNode => {
    if (value === null) return <span className="null">null</span>;
    if (value === undefined) return <span className="undefined">undefined</span>;

    if (typeof value === 'string') {
      return <span className="string">"{value}"</span>;
    }

    if (typeof value === 'number') {
      return <span className="number">{value}</span>;
    }

    if (typeof value === 'boolean') {
      return <span className="boolean">{value.toString()}</span>;
    }

    if (Array.isArray(value)) {
      if (value.length === 0) return <span className="array">[]</span>;

      const isExpanded = expandedKeys.has(key);
      return (
        <div className="array-container">
          <button
            className="expand-btn"
            onClick={() => toggleExpand(key)}
          >
            {isExpanded ? '▼' : '▶'} Array({value.length})
          </button>
          {isExpanded && (
            <div className="array-content" style={{ marginLeft: depth * 16 }}>
              {value.map((item, index) => (
                <div key={index} className="array-item">
                  <span className="index">[{index}]:</span>
                  {renderValue(item, `${key}.${index}`, depth + 1)}
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (typeof value === 'object') {
      const keys = Object.keys(value as object);
      if (keys.length === 0) return <span className="object">{'{}'}</span>;

      const isExpanded = expandedKeys.has(key);
      return (
        <div className="object-container">
          <button
            className="expand-btn"
            onClick={() => toggleExpand(key)}
          >
            {isExpanded ? '▼' : '▶'} Object({keys.length})
          </button>
          {isExpanded && (
            <div className="object-content" style={{ marginLeft: depth * 16 }}>
              {keys.map(k => (
                <div key={k} className="object-property">
                  <span className="key">{k}:</span>
                  {renderValue((value as Record<string, unknown>)[k], `${key}.${k}`, depth + 1)}
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    return <span>{String(value)}</span>;
  };

  const stateKeys = Object.keys(state);

  return (
    <div className="state-panel">
      <div className="state-header">
        <h3>Agent State</h3>
        <span className="key-count">{stateKeys.length} keys</span>
      </div>

      <div className="state-content">
        {stateKeys.length === 0 ? (
          <div className="empty-state">No state data</div>
        ) : (
          stateKeys.map(key => (
            <div
              key={key}
              className={`state-item ${hasChanged(key) ? 'changed' : ''}`}
            >
              <span className="state-key">{key}:</span>
              <div className="state-value">
                {renderValue(state[key], key)}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
```

## EventLog 컴포넌트

이벤트 히스토리를 표시합니다.

```typescript
// src/components/EventLog/EventLog.tsx
import React, { useRef, useEffect } from 'react';
import { AgentEvent } from '../../types/agent';
import './EventLog.css';

interface EventLogProps {
  events: AgentEvent[];
  maxHeight?: number;
}

const EVENT_ICONS: Record<string, string> = {
  started: '🚀',
  node_start: '▶️',
  node_end: '✅',
  token: '📝',
  state_update: '🔄',
  tool_start: '🔧',
  tool_end: '🔨',
  custom: '⭐',
  completed: '🏁',
  error: '❌',
};

export function EventLog({ events, maxHeight = 300 }: EventLogProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [events]);

  const formatTime = (timestamp: string) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('en-US', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      fractionalSecondDigits: 3,
    });
  };

  const getEventSummary = (event: AgentEvent): string => {
    switch (event.type) {
      case 'started':
        return 'Agent execution started';
      case 'node_start':
        return `Node "${event.node}" started`;
      case 'node_end':
        return `Node "${event.node}" completed`;
      case 'token':
        return `Token: "${event.token?.slice(0, 20)}${event.token && event.token.length > 20 ? '...' : ''}"`;
      case 'state_update':
        return `State updated (${Object.keys(event.state || {}).length} keys)`;
      case 'tool_start':
        return `Tool "${event.tool}" invoked`;
      case 'tool_end':
        return `Tool "${event.tool}" completed`;
      case 'custom':
        return `Custom event: ${event.name}`;
      case 'completed':
        return 'Agent execution completed';
      case 'error':
        return `Error: ${event.message}`;
      default:
        return event.type;
    }
  };

  return (
    <div className="event-log">
      <div className="event-log-header">
        <h3>Event Log</h3>
        <span className="event-count">{events.length} events</span>
      </div>

      <div
        ref={containerRef}
        className="event-log-content"
        style={{ maxHeight }}
      >
        {events.length === 0 ? (
          <div className="empty-log">No events yet</div>
        ) : (
          events.map((event, index) => (
            <div
              key={index}
              className={`event-item event-${event.type}`}
            >
              <span className="event-icon">
                {EVENT_ICONS[event.type] || '📌'}
              </span>
              <span className="event-time">
                {formatTime(event.timestamp)}
              </span>
              <span className="event-summary">
                {getEventSummary(event)}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
```

## ProgressBar 컴포넌트

전체 진행 상황을 표시합니다.

```typescript
// src/components/ProgressBar/ProgressBar.tsx
import React from 'react';
import './ProgressBar.css';

interface ProgressBarProps {
  current: number;
  total: number;
  currentLabel?: string;
}

export function ProgressBar({ current, total, currentLabel }: ProgressBarProps) {
  const percentage = total > 0 ? (current / total) * 100 : 0;

  return (
    <div className="progress-bar-container">
      <div className="progress-info">
        <span className="progress-label">
          {currentLabel || `Step ${current} of ${total}`}
        </span>
        <span className="progress-percentage">{Math.round(percentage)}%</span>
      </div>

      <div className="progress-bar">
        <div
          className="progress-fill"
          style={{ width: `${percentage}%` }}
        />
      </div>

      <div className="progress-steps">
        {Array.from({ length: total }).map((_, index) => (
          <div
            key={index}
            className={`progress-step ${
              index < current ? 'completed' :
              index === current ? 'active' : ''
            }`}
          />
        ))}
      </div>
    </div>
  );
}
```

## 다음 단계

- [아키텍처 가이드](/docs/architecture/overview) - 전체 시스템 설계
- [예제 프로젝트](/docs/examples/full-stack) - 전체 구현 예제
