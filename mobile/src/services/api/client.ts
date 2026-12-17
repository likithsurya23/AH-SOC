import axios from 'axios';
import { ENV } from '@/config/env';
import { attachAuthInterceptor } from './interceptors';

const apiClient = axios.create({
  baseURL: ENV.API_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

attachAuthInterceptor(apiClient);

export default apiClient;
