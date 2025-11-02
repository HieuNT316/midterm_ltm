import type { ThemeConfig } from 'antd';

export const mistVPNTheme: ThemeConfig = {
  token: {
    colorPrimary: '#cc0d00',
    colorSuccess: '#52c41a',
    colorWarning: '#faad14',
    colorError: '#ff4d4f',
    colorInfo: '#1677ff',
    colorLink: '#cc0d00',

    colorTextBase: '#000',
    colorBgBase: '#fff',

    borderRadius: 8,
    fontSize: 14,
    fontFamily:
      "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Oxygen', 'Ubuntu', 'Cantarell', 'Fira Sans', 'Droid Sans', 'Helvetica Neue', sans-serif",

    controlHeight: 40,
    controlHeightLG: 48,
    lineHeight: 1.5714285714285714,

    motionDurationMid: '0.2s',
    motionDurationSlow: '0.3s',
  },
  components: {
    Button: {
      controlHeight: 48,
      fontSize: 16,
      borderRadius: 10,
      primaryShadow: '0 4px 12px rgba(204, 13, 0, 0.25)',
    },
    Select: {
      controlHeight: 44,
      fontSize: 15,
      borderRadius: 8,
    },
    Card: {
      borderRadiusLG: 12,
      paddingLG: 20,
    },
    Badge: {
      fontSize: 13,
    },
  },
};

export const colorPalette = {
  blue: '#1677FF',
  purple: '#722ED1',
  cyan: '#13C2C2',
  green: '#52C41A',
  magenta: '#EB2F96',
  pink: '#EB2F96',
  red: '#F5222D',
  orange: '#FA8C16',
  yellow: '#FADB14',
  volcano: '#FA541C',
  geekblue: '#2F54EB',
  gold: '#FAAD14',
  lime: '#A0D911',
} as const;
