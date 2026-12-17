import type { AxiosInstance } from 'axios';
import { getAuthToken } from '@/services/storage/secure-storage';

export function attachAuthInterceptor(client: AxiosInstance): void {
  client.interceptors.request.use(async (config) => {
    const token = await getAuthToken();

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  });
}
