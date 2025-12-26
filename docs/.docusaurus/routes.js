import React from 'react';
import ComponentCreator from '@docusaurus/ComponentCreator';

export default [
  {
    path: '/langgraph-ui/en/markdown-page',
    component: ComponentCreator('/langgraph-ui/en/markdown-page', 'bcb'),
    exact: true
  },
  {
    path: '/langgraph-ui/en/docs',
    component: ComponentCreator('/langgraph-ui/en/docs', '785'),
    routes: [
      {
        path: '/langgraph-ui/en/docs',
        component: ComponentCreator('/langgraph-ui/en/docs', '5b9'),
        routes: [
          {
            path: '/langgraph-ui/en/docs',
            component: ComponentCreator('/langgraph-ui/en/docs', 'b28'),
            routes: [
              {
                path: '/langgraph-ui/en/docs/architecture/overview',
                component: ComponentCreator('/langgraph-ui/en/docs/architecture/overview', 'ddb'),
                exact: true,
                sidebar: "tutorialSidebar"
              },
              {
                path: '/langgraph-ui/en/docs/architecture/project-structure',
                component: ComponentCreator('/langgraph-ui/en/docs/architecture/project-structure', '159'),
                exact: true,
                sidebar: "tutorialSidebar"
              },
              {
                path: '/langgraph-ui/en/docs/category/시작하기',
                component: ComponentCreator('/langgraph-ui/en/docs/category/시작하기', '9df'),
                exact: true,
                sidebar: "tutorialSidebar"
              },
              {
                path: '/langgraph-ui/en/docs/category/실시간-web-ui',
                component: ComponentCreator('/langgraph-ui/en/docs/category/실시간-web-ui', '8fb'),
                exact: true,
                sidebar: "tutorialSidebar"
              },
              {
                path: '/langgraph-ui/en/docs/category/아키텍처',
                component: ComponentCreator('/langgraph-ui/en/docs/category/아키텍처', 'd94'),
                exact: true,
                sidebar: "tutorialSidebar"
              },
              {
                path: '/langgraph-ui/en/docs/category/예제',
                component: ComponentCreator('/langgraph-ui/en/docs/category/예제', 'cca'),
                exact: true,
                sidebar: "tutorialSidebar"
              },
              {
                path: '/langgraph-ui/en/docs/category/트레이싱-방법',
                component: ComponentCreator('/langgraph-ui/en/docs/category/트레이싱-방법', 'd43'),
                exact: true,
                sidebar: "tutorialSidebar"
              },
              {
                path: '/langgraph-ui/en/docs/examples/full-stack',
                component: ComponentCreator('/langgraph-ui/en/docs/examples/full-stack', '19f'),
                exact: true,
                sidebar: "tutorialSidebar"
              },
              {
                path: '/langgraph-ui/en/docs/getting-started/installation',
                component: ComponentCreator('/langgraph-ui/en/docs/getting-started/installation', 'b6f'),
                exact: true,
                sidebar: "tutorialSidebar"
              },
              {
                path: '/langgraph-ui/en/docs/getting-started/quick-start',
                component: ComponentCreator('/langgraph-ui/en/docs/getting-started/quick-start', 'cc4'),
                exact: true,
                sidebar: "tutorialSidebar"
              },
              {
                path: '/langgraph-ui/en/docs/intro',
                component: ComponentCreator('/langgraph-ui/en/docs/intro', '728'),
                exact: true,
                sidebar: "tutorialSidebar"
              },
              {
                path: '/langgraph-ui/en/docs/real-time-ui/overview',
                component: ComponentCreator('/langgraph-ui/en/docs/real-time-ui/overview', '704'),
                exact: true,
                sidebar: "tutorialSidebar"
              },
              {
                path: '/langgraph-ui/en/docs/real-time-ui/react-components',
                component: ComponentCreator('/langgraph-ui/en/docs/real-time-ui/react-components', 'ffe'),
                exact: true,
                sidebar: "tutorialSidebar"
              },
              {
                path: '/langgraph-ui/en/docs/real-time-ui/sse',
                component: ComponentCreator('/langgraph-ui/en/docs/real-time-ui/sse', 'cf4'),
                exact: true,
                sidebar: "tutorialSidebar"
              },
              {
                path: '/langgraph-ui/en/docs/real-time-ui/websocket',
                component: ComponentCreator('/langgraph-ui/en/docs/real-time-ui/websocket', 'eff'),
                exact: true,
                sidebar: "tutorialSidebar"
              },
              {
                path: '/langgraph-ui/en/docs/tracing/astream-events',
                component: ComponentCreator('/langgraph-ui/en/docs/tracing/astream-events', '9e3'),
                exact: true,
                sidebar: "tutorialSidebar"
              },
              {
                path: '/langgraph-ui/en/docs/tracing/callback-handler',
                component: ComponentCreator('/langgraph-ui/en/docs/tracing/callback-handler', 'fd1'),
                exact: true,
                sidebar: "tutorialSidebar"
              },
              {
                path: '/langgraph-ui/en/docs/tracing/langfuse',
                component: ComponentCreator('/langgraph-ui/en/docs/tracing/langfuse', 'd82'),
                exact: true,
                sidebar: "tutorialSidebar"
              },
              {
                path: '/langgraph-ui/en/docs/tracing/langsmith',
                component: ComponentCreator('/langgraph-ui/en/docs/tracing/langsmith', '3ae'),
                exact: true,
                sidebar: "tutorialSidebar"
              },
              {
                path: '/langgraph-ui/en/docs/tracing/overview',
                component: ComponentCreator('/langgraph-ui/en/docs/tracing/overview', '893'),
                exact: true,
                sidebar: "tutorialSidebar"
              }
            ]
          }
        ]
      }
    ]
  },
  {
    path: '/langgraph-ui/en/',
    component: ComponentCreator('/langgraph-ui/en/', 'bf4'),
    exact: true
  },
  {
    path: '*',
    component: ComponentCreator('*'),
  },
];
