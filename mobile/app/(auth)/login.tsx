
import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
} from 'react-native';
import { router } from 'expo-router';
import { loginUser } from '../../services/authService';
import { useAuth } from '../../context/AuthContext';

export default function LoginScreen() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert('Missing Details', 'Please enter email and password');
      return;
    }

    if (loading) return;

    try {
      setLoading(true);

      const response = await loginUser(email, password);

      Alert.alert(
        'Login Successful',
        `Welcome, ${response.user.name}!`,
        [
          {
            text: 'Continue',
            onPress: () => {
              login(response.user);
              router.replace('/(tabs)/home');
            },
          },
        ]
      );

    } catch (error: any) {
      const message =
        error.response?.data?.message ||
        (error.code === 'ECONNABORTED'
          ? 'Request timed out. Please try again.'
          : 'Unable to connect to the server. Check your backend connection.');

      Alert.alert('Login Failed', message);

    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-slate-50"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar barStyle="dark-content" />

      <ScrollView
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}
        className="flex-1"
        keyboardShouldPersistTaps="handled"
      >
        <View className="px-6 py-10">

          {/* Logo */}
          <View className="mb-9 items-center">
            <View className="mb-4 h-20 w-20 items-center justify-center rounded-3xl bg-blue-600">
              <Text className="text-4xl font-extrabold text-white">A</Text>
            </View>

            <Text className="text-2xl font-extrabold tracking-widest text-slate-900">
              ADAPTIVE AI
            </Text>

            <Text className="mt-2 text-center text-xs font-semibold tracking-widest text-slate-500">
              HONEYPOT & DECEPTION NETWORK
            </Text>
          </View>

          {/* Login Card */}
          <View className="rounded-3xl border border-slate-200 bg-white p-6">

            <Text className="text-3xl font-bold text-slate-900">
              Welcome Back
            </Text>

            <Text className="mb-8 mt-2 text-sm text-slate-500">
              Sign in to access your security dashboard.
            </Text>

            {/* Email */}
            <Text className="mb-2 text-sm font-semibold text-slate-700">
              Email Address
            </Text>

            <TextInput
              className="mb-6 h-14 rounded-xl border border-slate-200 px-4 text-base text-slate-900"
              placeholder="Enter your email"
              placeholderTextColor="#94A3B8"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              value={email}
              onChangeText={setEmail}
            />

            {/* Password */}
            <Text className="mb-2 text-sm font-semibold text-slate-700">
              Password
            </Text>

            <View className="mb-5 h-14 flex-row items-center rounded-xl border border-slate-200 px-4">
              <TextInput
                className="flex-1 text-base text-slate-900"
                placeholder="Enter your password"
                placeholderTextColor="#94A3B8"
                secureTextEntry={!showPassword}
                value={password}
                onChangeText={setPassword}
              />

              <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                <Text className="font-semibold text-blue-600">
                  {showPassword ? 'Hide' : 'Show'}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Remember Me */}
            <TouchableOpacity
              className="mb-7 flex-row items-center"
              onPress={() => setRemember(!remember)}
            >
              <View
                className={`h-5 w-5 items-center justify-center rounded border ${remember
                  ? 'border-blue-600 bg-blue-600'
                  : 'border-slate-400 bg-white'
                  }`}
              >
                {remember && (
                  <Text className="text-xs font-bold text-white">✓</Text>
                )}
              </View>

              <Text className="ml-3 text-sm text-slate-600">
                Remember me
              </Text>
            </TouchableOpacity>

            {/* Login Button */}
            <TouchableOpacity
              className="h-14 items-center justify-center rounded-xl bg-blue-600 active:bg-blue-700"
              onPress={handleLogin}
              disabled={loading}
              style={{ opacity: loading ? 0.7 : 1 }}
            >
              <Text className="text-base font-bold text-white">
                {loading ? 'Signing In...' : 'Sign In'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Footer */}
          <View className="mt-9 items-center">
            <Text className="text-center text-xs font-semibold tracking-widest text-slate-500">
              AI-POWERED CYBER THREAT MONITORING
            </Text>

            <Text className="mt-2 text-xs text-slate-400">
              Version 1.0.0
            </Text>
          </View>

        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
