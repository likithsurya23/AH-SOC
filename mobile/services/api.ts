
import axios from 'axios';
import * as SecureStore from 'expo-secure-store';

const API = axios.create({
    baseURL: 'http://10.0.2.2:5000/api',
    timeout: 15000,
    headers: {
        'Content-Type': 'application/json',
    },
});

API.interceptors.request.use(async (config) => {
    const token = await SecureStore.getItemAsync('authToken');

    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
});

export default API;
