import {
  VGEN_REPORT_REASONS,
  type VGenReportReasonCode,
} from '@vgen/sdk';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RADIUS, SPACING } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';

interface ChatOptionsModalProps {
  readonly visible: boolean;
  readonly participantName: string;
  readonly participantHandle: string | null;
  readonly isPinned: boolean;
  readonly isArchived: boolean;
  readonly isBlocked: boolean;
  readonly canBlockOrReport: boolean;
  readonly busy?: boolean;
  readonly onClose: () => void;
  readonly onViewProfile?: () => void;
  readonly onTogglePin: () => void;
  readonly onToggleArchive: () => void;
  readonly onPressBlock: () => void;
  readonly onPressReport: () => void;
}

export function ChatOptionsModal({
  visible,
  participantName,
  participantHandle,
  isPinned,
  isArchived,
  isBlocked,
  canBlockOrReport,
  busy = false,
  onClose,
  onViewProfile,
  onTogglePin,
  onToggleArchive,
  onPressBlock,
  onPressReport,
}: ChatOptionsModalProps) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const displayTarget = participantHandle ? `@${participantHandle}` : participantName;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: palette.overlay }]}
          onPress={onClose}
        />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
              marginBottom: Math.max(insets.bottom, 10),
            },
          ]}
        >
          <View style={styles.sheetHeader}>
            <Text numberOfLines={1} style={[styles.sheetTitle, { color: palette.text }]}>
              {participantName}
            </Text>
            {participantHandle && (
              <Text numberOfLines={1} style={[styles.sheetSub, { color: palette.textMuted }]}>
                @{participantHandle}
              </Text>
            )}
          </View>

          {onViewProfile && participantHandle && (
            <Pressable
              disabled={busy}
              onPress={onViewProfile}
              style={({ pressed }) => [
                styles.row,
                pressed && { backgroundColor: palette.surfaceElevated },
              ]}
            >
              <Ionicons name="person-circle-outline" size={20} color={palette.textSecondary} />
              <Text style={[styles.rowText, { color: palette.text }]}>View profile</Text>
            </Pressable>
          )}

          <Pressable
            disabled={busy}
            onPress={onTogglePin}
            style={({ pressed }) => [
              styles.row,
              pressed && { backgroundColor: palette.surfaceElevated },
            ]}
          >
            <Ionicons
              name={isPinned ? 'pin' : 'pin-outline'}
              size={20}
              color={palette.accent}
            />
            <Text style={[styles.rowText, { color: palette.text }]}>
              {isPinned ? 'Unpin chat' : 'Pin chat'}
            </Text>
          </Pressable>

          <Pressable
            disabled={busy}
            onPress={onToggleArchive}
            style={({ pressed }) => [
              styles.row,
              pressed && { backgroundColor: palette.surfaceElevated },
            ]}
          >
            <Ionicons
              name={isArchived ? 'arrow-undo-outline' : 'archive-outline'}
              size={20}
              color={palette.accent}
            />
            <Text style={[styles.rowText, { color: palette.text }]}>
              {isArchived ? 'Unarchive chat' : 'Archive chat'}
            </Text>
          </Pressable>

          {canBlockOrReport && (
            <>
              <View style={[styles.divider, { backgroundColor: palette.border }]} />

              <Pressable
                disabled={busy}
                onPress={onPressBlock}
                style={({ pressed }) => [
                  styles.row,
                  pressed && { backgroundColor: palette.surfaceElevated },
                ]}
              >
                <Ionicons
                  name={isBlocked ? 'checkmark-circle-outline' : 'ban-outline'}
                  size={20}
                  color={isBlocked ? palette.accent : palette.danger}
                />
                <Text
                  style={[
                    styles.rowText,
                    { color: isBlocked ? palette.text : palette.danger },
                  ]}
                >
                  {isBlocked ? `Unblock ${displayTarget}` : `Block ${displayTarget}`}
                </Text>
              </Pressable>

              <Pressable
                disabled={busy}
                onPress={onPressReport}
                style={({ pressed }) => [
                  styles.row,
                  pressed && { backgroundColor: palette.surfaceElevated },
                ]}
              >
                <Ionicons name="flag-outline" size={20} color={palette.danger} />
                <Text style={[styles.rowText, { color: palette.danger }]}>
                  Report {displayTarget}
                </Text>
              </Pressable>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

interface ConfirmBlockModalProps {
  readonly visible: boolean;
  readonly participantName: string;
  readonly participantHandle: string | null;
  readonly isCurrentlyBlocked: boolean;
  readonly submitting: boolean;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}

export function ConfirmBlockModal({
  visible,
  participantName,
  participantHandle,
  isCurrentlyBlocked,
  submitting,
  onCancel,
  onConfirm,
}: ConfirmBlockModalProps) {
  const { palette } = useTheme();
  const label = participantHandle ? `@${participantHandle}` : participantName;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.centerBackdrop}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: palette.overlay }]}
          onPress={onCancel}
        />
        <View
          style={[
            styles.dialog,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.dialogHeaderRow}>
            <Ionicons
              name={isCurrentlyBlocked ? 'checkmark-circle-outline' : 'ban-outline'}
              size={22}
              color={isCurrentlyBlocked ? palette.accent : palette.danger}
            />
            <Text style={[styles.dialogTitle, { color: palette.text }]}>
              {isCurrentlyBlocked ? `Unblock ${label}?` : `Block ${label}?`}
            </Text>
          </View>
          <Text style={[styles.dialogBody, { color: palette.textSecondary }]}>
            {isCurrentlyBlocked
              ? `You will be able to exchange messages and interact with ${label} again on VGen.`
              : `${label} will no longer be able to send you messages or request commissions from you. You can unblock them anytime.`}
          </Text>
          <View style={styles.dialogActions}>
            <Pressable
              disabled={submitting}
              onPress={onCancel}
              style={[
                styles.dialogBtn,
                { backgroundColor: palette.surfaceElevated, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.dialogBtnText, { color: palette.text }]}>Cancel</Text>
            </Pressable>
            <Pressable
              disabled={submitting}
              onPress={onConfirm}
              style={[
                styles.dialogBtn,
                {
                  backgroundColor: isCurrentlyBlocked ? palette.accent : palette.danger,
                  borderColor: isCurrentlyBlocked ? palette.accent : palette.danger,
                },
              ]}
            >
              {submitting ? (
                <ActivityIndicator
                  size="small"
                  color={isCurrentlyBlocked ? palette.accentText : '#FFFFFF'}
                />
              ) : (
                <Text
                  style={[
                    styles.dialogBtnText,
                    { color: isCurrentlyBlocked ? palette.accentText : '#FFFFFF' },
                  ]}
                >
                  {isCurrentlyBlocked ? 'Unblock' : 'Block user'}
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

interface ReportUserModalProps {
  readonly visible: boolean;
  readonly participantName: string;
  readonly participantHandle: string | null;
  readonly submitting: boolean;
  readonly error: string | null;
  readonly onCancel: () => void;
  readonly onSubmit: (reason: VGenReportReasonCode, details: string) => void;
}

export function ReportUserModal({
  visible,
  participantName,
  participantHandle,
  submitting,
  error,
  onCancel,
  onSubmit,
}: ReportUserModalProps) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const [reason, setReason] = useState<VGenReportReasonCode>('HARASSMENT');
  const [details, setDetails] = useState('');

  useEffect(() => {
    if (visible) {
      setReason('HARASSMENT');
      setDetails('');
    }
  }, [visible]);

  const label = participantHandle ? `@${participantHandle}` : participantName;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: palette.overlay }]}
          onPress={onCancel}
        />
        <View
          style={[
            styles.reportSheet,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
              marginBottom: Math.max(insets.bottom, 10),
            },
          ]}
        >
          <View style={styles.reportHead}>
            <View style={styles.dialogHeaderRow}>
              <Ionicons name="flag" size={18} color={palette.danger} />
              <Text style={[styles.dialogTitle, { color: palette.text }]}>
                Report {label}
              </Text>
            </View>
            <Pressable onPress={onCancel} hitSlop={8}>
              <Ionicons name="close" size={20} color={palette.textMuted} />
            </Pressable>
          </View>

          <Text style={[styles.reportSubtitle, { color: palette.textMuted }]}>
            Select a reason for reporting this user to VGen moderation:
          </Text>

          <ScrollView style={styles.reasonsList} showsVerticalScrollIndicator={false}>
            {VGEN_REPORT_REASONS.map((opt) => {
              const selected = opt.code === reason;
              return (
                <Pressable
                  key={opt.code}
                  onPress={() => setReason(opt.code)}
                  style={[
                    styles.reasonRow,
                    {
                      backgroundColor: selected ? palette.surfaceElevated : 'transparent',
                      borderColor: selected ? palette.accent : palette.border,
                    },
                  ]}
                >
                  <Ionicons
                    name={selected ? 'radio-button-on' : 'radio-button-off'}
                    size={18}
                    color={selected ? palette.accent : palette.textMuted}
                  />
                  <Text style={[styles.reasonText, { color: palette.text }]}>{opt.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <TextInput
            value={details}
            onChangeText={setDetails}
            placeholder="Additional details (optional)..."
            placeholderTextColor={palette.textMuted}
            multiline
            maxLength={1000}
            style={[
              styles.detailsInput,
              {
                backgroundColor: palette.bg,
                borderColor: palette.border,
                color: palette.text,
              },
            ]}
          />

          {error && (
            <Text style={[styles.reportError, { color: palette.danger }]}>{error}</Text>
          )}

          <View style={styles.dialogActions}>
            <Pressable
              disabled={submitting}
              onPress={onCancel}
              style={[
                styles.dialogBtn,
                { backgroundColor: palette.surfaceElevated, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.dialogBtnText, { color: palette.text }]}>Cancel</Text>
            </Pressable>
            <Pressable
              disabled={submitting}
              onPress={() => onSubmit(reason, details)}
              style={[
                styles.dialogBtn,
                { backgroundColor: palette.danger, borderColor: palette.danger },
              ]}
            >
              {submitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={[styles.dialogBtnText, { color: '#FFFFFF' }]}>Submit Report</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    padding: SPACING.md,
  },
  centerBackdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  sheet: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: SPACING.md,
    gap: 4,
  },
  sheetHeader: {
    paddingHorizontal: SPACING.sm,
    paddingBottom: SPACING.xs,
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  sheetSub: {
    fontSize: 12,
    marginTop: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
  },
  rowText: {
    fontSize: 14,
    fontWeight: '700',
  },
  divider: {
    height: 1,
    marginVertical: 4,
  },
  dialog: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  dialogHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dialogTitle: {
    fontSize: 17,
    fontWeight: '900',
  },
  dialogBody: {
    fontSize: 13,
    lineHeight: 19,
  },
  dialogActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: SPACING.sm,
    marginTop: 4,
  },
  dialogBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    minWidth: 92,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialogBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
  reportSheet: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.sm,
    maxHeight: '85%',
  },
  reportHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  reportSubtitle: {
    fontSize: 12,
    lineHeight: 17,
  },
  reasonsList: {
    maxHeight: 240,
  },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    marginBottom: 6,
  },
  reasonText: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  detailsInput: {
    minHeight: 68,
    maxHeight: 110,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    textAlignVertical: 'top',
  },
  reportError: {
    fontSize: 12,
    fontWeight: '600',
  },
});
