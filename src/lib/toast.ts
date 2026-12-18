import { message } from 'antd';

export const toast = {
  success: (content: string): ReturnType<typeof message.success> => message.success(content),
  error: (content: string): ReturnType<typeof message.error> => message.error(content),
  info: (content: string): ReturnType<typeof message.info> => message.info(content),
  warning: (content: string): ReturnType<typeof message.warning> => message.warning(content),
  loading: (content: string): ReturnType<typeof message.loading> => message.loading(content),
};
