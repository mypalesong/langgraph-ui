import {themes as prismThemes} from 'prism-react-renderer';
import type {Config} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';

const config: Config = {
  title: 'LangGraph Agent Tracing Guide',
  tagline: 'Real-time Agent Visualization & Debugging for Web UI',
  favicon: 'img/favicon.ico',

  future: {
    v4: true,
  },

  url: 'https://mypalesong.github.io',
  baseUrl: '/langgraph-ui/',

  organizationName: 'mypalesong',
  projectName: 'langgraph-ui',

  onBrokenLinks: 'throw',

  i18n: {
    defaultLocale: 'ko',
    locales: ['ko', 'en'],
  },

  presets: [
    [
      'classic',
      {
        docs: {
          sidebarPath: './sidebars.ts',
          editUrl:
            'https://github.com/mypalesong/langgraph-ui/tree/guide/docs/',
        },
        blog: false,
        theme: {
          customCss: './src/css/custom.css',
        },
      } satisfies Preset.Options,
    ],
  ],

  themeConfig: {
    image: 'img/langgraph-social-card.png',
    colorMode: {
      respectPrefersColorScheme: true,
    },
    navbar: {
      title: 'LangGraph Tracing',
      logo: {
        alt: 'LangGraph Tracing Logo',
        src: 'img/logo.svg',
      },
      items: [
        {
          type: 'docSidebar',
          sidebarId: 'tutorialSidebar',
          position: 'left',
          label: 'Guide',
        },
        {
          href: 'https://github.com/mypalesong/langgraph-ui',
          label: 'GitHub',
          position: 'right',
        },
      ],
    },
    footer: {
      style: 'dark',
      links: [
        {
          title: 'Documentation',
          items: [
            {
              label: 'Introduction',
              to: '/docs/intro',
            },
            {
              label: 'Quick Start',
              to: '/docs/getting-started/quick-start',
            },
          ],
        },
        {
          title: 'Resources',
          items: [
            {
              label: 'LangGraph Docs',
              href: 'https://langchain-ai.github.io/langgraph/',
            },
            {
              label: 'LangSmith',
              href: 'https://smith.langchain.com/',
            },
            {
              label: 'Langfuse',
              href: 'https://langfuse.com/',
            },
          ],
        },
        {
          title: 'Community',
          items: [
            {
              label: 'GitHub',
              href: 'https://github.com/mypalesong/langgraph-ui',
            },
            {
              label: 'LangChain Discord',
              href: 'https://discord.gg/langchain',
            },
          ],
        },
      ],
      copyright: `Copyright © ${new Date().getFullYear()} LangGraph Agent Tracing Guide. Built with Docusaurus.`,
    },
    prism: {
      theme: prismThemes.github,
      darkTheme: prismThemes.dracula,
      additionalLanguages: ['python', 'bash', 'json', 'typescript'],
    },
  } satisfies Preset.ThemeConfig,
};

export default config;
