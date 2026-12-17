import React from 'react';
import { Alert, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GradientButton } from '@/components/ui/GradientButton';
import { Input } from '@/components/ui/Input';
import { colors } from '@/theme';

interface LoginFormProps {
  email: string;
  password: string;
  showPassword: boolean;
  remember: boolean;
  loading: boolean;
  emailError?: string;
  passwordError?: string;
  authError?: string;
  onChangeEmail: (value: string) => void;
  onBlurEmail: () => void;
  onChangePassword: (value: string) => void;
  onBlurPassword: () => void;
  onToggleShowPassword: () => void;
  onToggleRemember: () => void;
  onSubmit: () => void;
}

export function LoginForm({
  email,
  password,
  showPassword,
  remember,
  loading,
  emailError,
  passwordError,
  authError,
  onChangeEmail,
  onBlurEmail,
  onChangePassword,
  onBlurPassword,
  onToggleShowPassword,
  onToggleRemember,
  onSubmit,
}: LoginFormProps) {
  return (
    <View>
      <Text
        style={{
          fontSize: 28,
          fontWeight: '700',
          lineHeight: 34,
          color: colors.text.primary,
        }}
      >
        Welcome back
      </Text>

      <Text
        className="mb-5 mt-1 text-sm"
        style={{ color: colors.text.muted }}
      >
        Sign in to your security workspace.
      </Text>

      {authError ? (
        <View
          className="mb-4 flex-row items-center rounded-xl border px-3.5 py-3"
          style={{
            backgroundColor: '#FEF2F2',
            borderColor: '#FECACA',
          }}
          accessibilityRole="alert"
        >
          <Ionicons
            name="alert-circle-outline"
            size={18}
            color={colors.status.error}
          />
          <Text
            className="ml-2.5 flex-1 text-xs font-medium"
            style={{ color: colors.status.error }}
          >
            {authError}
          </Text>
        </View>
      ) : null}

      <Input
        label="Email address"
        leadingIcon="mail-outline"
        placeholder="Enter your email"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        textContentType="emailAddress"
        returnKeyType="next"
        value={email}
        onChangeText={onChangeEmail}
        onBlur={onBlurEmail}
        error={emailError}
      />

      <Input
        label="Password"
        leadingIcon="lock-closed-outline"
        trailingIcon={showPassword ? 'eye-off-outline' : 'eye-outline'}
        trailingAccessibilityLabel={
          showPassword ? 'Hide password' : 'Show password'
        }
        onTrailingPress={onToggleShowPassword}
        placeholder="Enter your password"
        secureTextEntry={!showPassword}
        textContentType="password"
        returnKeyType="done"
        onSubmitEditing={onSubmit}
        value={password}
        onChangeText={onChangePassword}
        onBlur={onBlurPassword}
        error={passwordError}
      />

      <View className="mb-6 mt-0.5 flex-row items-center justify-between">
        <TouchableOpacity
          className="flex-row items-center"
          onPress={onToggleRemember}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: remember }}
        >
          <View
            className="h-5 w-5 items-center justify-center rounded border"
            style={{
              borderColor: remember
                ? colors.brand.primary
                : colors.border.default,
              backgroundColor: remember
                ? colors.brand.primary
                : colors.background.surface,
            }}
          >
            {remember ? (
              <Ionicons name="checkmark" size={14} color={colors.text.inverse} />
            ) : null}
          </View>

          <Text
            className="ml-2.5 text-sm font-medium"
            style={{ color: colors.text.secondary }}
          >
            Remember me
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => {
            console.log('[Auth] Forgot password pressed');
            Alert.alert(
              'Password Reset',
              'Password reset is managed by your security administrator.'
            );
          }}
          accessibilityRole="button"
        >
          <Text
            className="text-sm font-medium"
            style={{ color: colors.brand.primary }}
          >
            Forgot password?
          </Text>
        </TouchableOpacity>
      </View>

      <GradientButton
        title="Secure sign in"
        loadingTitle="Signing in..."
        loading={loading}
        trailingIcon="arrow-forward"
        onPress={onSubmit}
      />
    </View>
  );
}
