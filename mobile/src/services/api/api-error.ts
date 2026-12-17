import axios from 'axios';
import { ENV } from '@/config/env';

export type ApiErrorKind =
  | 'network'
  | 'timeout'
  | 'auth'
  | 'server'
  | 'unknown';

export interface ClassifiedApiError {
  kind: ApiErrorKind;
  message: string;
  status?: number;
}

export function classifyApiError(error: unknown): ClassifiedApiError {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    const serverMessage = (
      error.response?.data as { message?: string } | undefined
    )?.message;

    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      return {
        kind: 'timeout',
        message: 'Request timed out. Verify the backend is responding.',
      };
    }

    if (!error.response) {
      return {
        kind: 'network',
        message: `Unable to reach the server at ${ENV.API_URL}. Ensure the backend is running and reachable on this network.`,
      };
    }

    if (status === 400 || status === 401 || status === 403 || status === 409) {
      return {
        kind: 'auth',
        status,
        message: serverMessage || 'Invalid request or credentials.',
      };
    }

    if (status && status >= 500) {
      return {
        kind: 'server',
        status,
        message:
          serverMessage ||
          `Server error (HTTP ${status}). Please try again later.`,
      };
    }

    return {
      kind: 'unknown',
      status,
      message: serverMessage || 'An unexpected error occurred.',
    };
  }

  return {
    kind: 'unknown',
    message: 'An unexpected error occurred.',
  };
}

export function getApiErrorMessage(error: unknown): string {
  return classifyApiError(error).message;
}
