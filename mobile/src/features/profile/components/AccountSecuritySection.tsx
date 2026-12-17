import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { GradientButton } from '@/components/ui/GradientButton';
import { Input } from '@/components/ui/Input';
import { changePassword } from '@/features/auth/services/auth.api';
import { getApiErrorMessage } from '@/services/api/api-error';
import { colors } from '@/theme';

interface AccountSecuritySectionProps {
  hasStoredToken: boolean | null;
}

export function AccountSecuritySection({
  hasStoredToken,
}: AccountSecuritySectionProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [touched, setTouched] = useState({
    current: false,
    next: false,
    confirm: false,
  });
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const currentError =
    (submitted || touched.current) && !currentPassword.trim()
      ? 'Current password is required'
      : undefined;

  const newError =
    submitted || touched.next
      ? !newPassword.trim()
        ? 'New password is required'
        : newPassword.length < 8
          ? 'Password must contain at least 8 characters'
          : undefined
      : undefined;

  const confirmError =
    submitted || touched.confirm
      ? !confirmPassword.trim()
        ? 'Please confirm your new password'
        : confirmPassword !== newPassword
          ? 'Passwords do not match'
          : undefined
      : undefined;

  const handleUpdatePassword = async () => {
    setSubmitted(true);
    setStatusMessage(null);

    if (
      !currentPassword.trim() ||
      !newPassword.trim() ||
      newPassword.length < 8 ||
      confirmPassword !== newPassword
    ) {
      return;
    }

    try {
      setLoading(true);
      const res = await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSubmitted(false);
      setTouched({ current: false, next: false, confirm: false });
      setStatusMessage({
        type: 'success',
        text: res.message || 'Password updated successfully.',
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: getApiErrorMessage(err),
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <View>
      {/* Session & Token Card */}
      <Card
        className="mb-4 p-4"
        style={{
          borderColor: colors.border.light,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.04,
          shadowRadius: 8,
          elevation: 2,
        }}
      >
        <View className="flex-row items-center">
          <View
            className="mr-3 h-10 w-10 items-center justify-center rounded-xl"
            style={{ backgroundColor: '#F0FDF4' }}
          >
            <Ionicons
              name="key-outline"
              size={20}
              color={colors.status.success}
            />
          </View>
          <View className="flex-1">
            <Text
              className="text-sm font-bold"
              style={{ color: colors.text.primary }}
            >
              Session Token Storage
            </Text>
            <Text
              className="mt-0.5 text-xs"
              style={{ color: colors.text.secondary }}
            >
              Expo SecureStore JWT:{' '}
              <Text className="font-bold">
                {hasStoredToken === null
                  ? 'Checking...'
                  : hasStoredToken
                    ? 'Active'
                    : 'Not found'}
              </Text>
            </Text>
          </View>
        </View>
      </Card>

      {/* Update Password Card */}
      <Card
        className="p-4"
        style={{
          borderColor: colors.border.light,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.04,
          shadowRadius: 8,
          elevation: 2,
        }}
      >
        <Text
          className="mb-3 text-base font-bold"
          style={{ color: colors.text.primary }}
        >
          Update Password
        </Text>

        {statusMessage ? (
          <View
            className="mb-4 rounded-xl border px-3 py-2.5"
            style={{
              backgroundColor:
                statusMessage.type === 'success' ? '#F0FDF4' : '#FEF2F2',
              borderColor:
                statusMessage.type === 'success' ? '#BBF7D0' : '#FECACA',
            }}
          >
            <Text
              className="text-xs font-medium"
              style={{
                color:
                  statusMessage.type === 'success'
                    ? colors.status.success
                    : colors.status.error,
              }}
            >
              {statusMessage.text}
            </Text>
          </View>
        ) : null}

        <Input
          label="Current Password"
          leadingIcon="lock-closed-outline"
          trailingIcon={showCurrent ? 'eye-off-outline' : 'eye-outline'}
          trailingAccessibilityLabel={
            showCurrent ? 'Hide current password' : 'Show current password'
          }
          onTrailingPress={() => setShowCurrent((prev) => !prev)}
          placeholder="Enter current password"
          secureTextEntry={!showCurrent}
          value={currentPassword}
          onChangeText={setCurrentPassword}
          onBlur={() => setTouched((prev) => ({ ...prev, current: true }))}
          error={currentError}
        />

        <Input
          label="New Password"
          leadingIcon="lock-closed-outline"
          trailingIcon={showNew ? 'eye-off-outline' : 'eye-outline'}
          trailingAccessibilityLabel={
            showNew ? 'Hide new password' : 'Show new password'
          }
          onTrailingPress={() => setShowNew((prev) => !prev)}
          placeholder="Minimum 8 characters"
          secureTextEntry={!showNew}
          value={newPassword}
          onChangeText={setNewPassword}
          onBlur={() => setTouched((prev) => ({ ...prev, next: true }))}
          error={newError}
        />

        <Input
          label="Confirm New Password"
          leadingIcon="lock-closed-outline"
          trailingIcon={showConfirm ? 'eye-off-outline' : 'eye-outline'}
          trailingAccessibilityLabel={
            showConfirm ? 'Hide confirm password' : 'Show confirm password'
          }
          onTrailingPress={() => setShowConfirm((prev) => !prev)}
          placeholder="Re-enter new password"
          secureTextEntry={!showConfirm}
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          onBlur={() => setTouched((prev) => ({ ...prev, confirm: true }))}
          error={confirmError}
        />

        <View className="mt-2">
          <GradientButton
            title="Update password"
            loadingTitle="Updating..."
            loading={loading}
            disabled={loading}
            trailingIcon="shield-checkmark-outline"
            onPress={handleUpdatePassword}
          />
        </View>
      </Card>
    </View>
  );
}
