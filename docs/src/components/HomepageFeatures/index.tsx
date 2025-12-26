import type {ReactNode} from 'react';
import clsx from 'clsx';
import Heading from '@theme/Heading';
import styles from './styles.module.css';

type FeatureItem = {
  title: string;
  description: ReactNode;
  icon: string;
};

const FeatureList: FeatureItem[] = [
  {
    title: 'Real-time Tracing',
    icon: '🔍',
    description: (
      <>
        LangGraph 에이전트의 모든 동작을 실시간으로 추적합니다.
        노드 실행, LLM 호출, 도구 사용을 모두 모니터링하세요.
      </>
    ),
  },
  {
    title: 'Web UI Visualization',
    icon: '📊',
    description: (
      <>
        WebSocket과 SSE를 통해 React UI에서 에이전트 실행 과정을
        실시간으로 시각화합니다. 그래프 플로우, 토큰 스트리밍, 상태 변화를 확인하세요.
      </>
    ),
  },
  {
    title: 'Multiple Integrations',
    icon: '🔗',
    description: (
      <>
        LangSmith, Langfuse 등 다양한 관찰 도구와 연동하거나,
        커스텀 콜백 핸들러로 완전한 제어권을 가지세요.
      </>
    ),
  },
];

function Feature({title, icon, description}: FeatureItem) {
  return (
    <div className={clsx('col col--4')}>
      <div className="text--center">
        <div style={{fontSize: '4rem', marginBottom: '1rem'}}>{icon}</div>
      </div>
      <div className="text--center padding-horiz--md">
        <Heading as="h3">{title}</Heading>
        <p>{description}</p>
      </div>
    </div>
  );
}

export default function HomepageFeatures(): ReactNode {
  return (
    <section className={styles.features}>
      <div className="container">
        <div className="row">
          {FeatureList.map((props, idx) => (
            <Feature key={idx} {...props} />
          ))}
        </div>
      </div>
    </section>
  );
}
