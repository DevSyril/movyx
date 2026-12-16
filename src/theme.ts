import { tokens } from './theme/tokens';

export const theme = {
  token: {
    colorPrimary: tokens.colorPrimary,
    colorBgBase: tokens.colorBgBase,
    colorBgContainer: tokens.colorBgContainer,
    colorBgElevated: tokens.colorBgElevated,
    colorBorder: tokens.colorBorder,
    colorText: tokens.colorText,
    colorTextSecondary: tokens.colorTextSecondary,
    borderRadius: tokens.borderRadius,
    fontFamily: tokens.fontFamily,
  },
  components: {
    Button: { controlHeight: 44 },
    Input: { controlHeight: 44 },
    Select: { controlHeight: 44 },
    Card: { padding: 16 },
  },
} as const;
