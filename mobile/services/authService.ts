
import API from './api';
import * as SecureStore from 'expo-secure-store';

export interface LoginResponse {
    message: string;
    token: string;
    user: {
        id: string;
        name: string;
        email: string;
        role: string;
    };
}

export const loginUser = async (
    email: string,
    password: string
): Promise<LoginResponse> => {
    const response = await API.post<LoginResponse>('/auth/login', {
        email: email.trim().toLowerCase(),
        password,
    });

    await SecureStore.setItemAsync(
        'authToken',
        response.data.token
    );

    return response.data;
};

export const logoutUser = async () => {
    await SecureStore.deleteItemAsync('authToken');
};
