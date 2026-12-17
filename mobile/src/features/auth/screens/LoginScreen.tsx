import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Card } from '@/components/ui/Card';
import { getApiErrorMessage } from '@/services/api/api-error';
import { colors } from '@/theme';
import { AuthHeroHeader } from '../components/AuthHeroHeader';
import { LoginForm } from '../components/LoginForm';
import { useAuth } from '../hooks/useAuth';
import { loginUser } from '../services/auth.api';

function validateEmail(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return 'Email address is required';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return 'Enter a valid email address';
  }
  return undefined;
}

function validatePassword(value: string): string | undefined {
  if (!value.trim()) return 'Password is required';
  return undefined;
}

export function LoginScreen() {
  const { login } = useAuth();
  const insets = useSafeAreaInsets();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [loading, setLoading] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [authError, setAuthError] = useState<string | undefined>();

  const emailError =
    submitted || emailTouched ? validateEmail(email) : undefined;
  const passwordError =
    submitted || passwordTouched ? validatePassword(password) : undefined;

  const handleLogin = async () => {
    console.log('[Auth] Secure sign in pressed', { email: email.trim() });
    setSubmitted(true);
    setAuthError(undefined);

    if (validateEmail(email) || validatePassword(password)) {
      console.log('[Auth] Login validation failed');
      return;
    }

    if (loading) return;

    try {
      setLoading(true);
      console.log('[Auth] Calling loginUser API');
      const response = await loginUser(email, password);
      console.log('[Auth] Login succeeded for user:', response.user.email);

      Alert.alert('Login Successful', `Welcome, ${response.user.name}!`, [
        {
          text: 'Continue',
          onPress: () => {
            console.log('[Auth] Continue pressed, updating AuthProvider state');
            login(response.user);
          },
        },
      ]);
    } catch (error) {
      const msg = getApiErrorMessage(error);
      console.log('[Auth] Login failed:', msg);
      setAuthError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      className="flex-1"
      style={{ backgroundColor: colors.background.primary }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar style="light" />

      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          backgroundColor: colors.background.primary,
          paddingBottom: Math.max(insets.bottom, 16) + 12,
        }}
        className="flex-1"
        bounces={false}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <AuthHeroHeader />

        <Card
          className="bg-white"
          style={{
            marginTop: -36,
            marginHorizontal: 20,
            padding: 24,
            borderRadius: 24,
            borderWidth: 1,
            borderColor: colors.border.light,
            shadowColor: '#000000',
            shadowOffset: { width: 0, height: 10 },
            shadowOpacity: 0.1,
            shadowRadius: 18,
            elevation: 6,
          }}
        >
          <LoginForm
            email={email}
            password={password}
            showPassword={showPassword}
            remember={remember}
            loading={loading}
            emailError={emailError}
            passwordError={passwordError}
            authError={authError}
            onChangeEmail={(value) => {
              setEmail(value);
              if (authError) setAuthError(undefined);
            }}
            onBlurEmail={() => setEmailTouched(true)}
            onChangePassword={(value) => {
              setPassword(value);
              if (authError) setAuthError(undefined);
            }}
            onBlurPassword={() => setPasswordTouched(true)}
            onToggleShowPassword={() => {
              console.log('[Auth] Toggle password visibility:', !showPassword);
              setShowPassword(!showPassword);
            }}
            onToggleRemember={() => {
              console.log('[Auth] Toggle Remember me:', !remember);
              setRemember(!remember);
            }}
            onSubmit={handleLogin}
          />
        </Card>

        <View className="mt-6 items-center px-6">
          <View className="w-full flex-row items-center">
            <View
              className="h-[1px] flex-1"
              style={{ backgroundColor: colors.border.light }}
            />
            <View className="mx-3 flex-row items-center">
              <Ionicons
                name="shield-checkmark-outline"
                size={14}
                color={colors.text.muted}
              />
              <Text
                className="ml-1.5 text-xs font-medium"
                style={{ color: colors.text.muted }}
              >
                Authorized personnel only
              </Text>
            </View>
            <View
              className="h-[1px] flex-1"
              style={{ backgroundColor: colors.border.light }}
            />
          </View>

          <Text
            className="mt-4 text-[13px] font-semibold"
            style={{ color: colors.text.secondary }}
          >
            Adaptive AI Honeypot
          </Text>

          <Text
            className="mt-1 text-xs"
            style={{ color: colors.text.muted }}
          >
            Version 1.0.0
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
