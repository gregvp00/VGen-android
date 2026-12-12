import {
  isVideoMediaUrl,
  type VGenListItemKind,
  type VGenListVisibility,
  type VGenSavedListSummary,
} from '@vgen/sdk';
import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useRouter, type Href } from 'expo-router';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useItemSavedListIds, useSavedLists } from '../hooks/useVGenQueries';
import { useAuth, useVGenClient } from '../sdk/VGenClientProvider';
import { RADIUS, SPACING } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';

export interface SaveTargetItem {
  readonly kind: VGenListItemKind;
  readonly itemId: string;
  readonly title: string;
  readonly imageUrl?: string | null;
}

interface SavedListsContextValue {
  readonly lists: readonly VGenSavedListSummary[];
  readonly isLoadingLists: boolean;
  isItemSaved: (kind: VGenListItemKind, itemId: string) => boolean;
  openSaveToList: (target: SaveTargetItem) => void;
  openCreateList: () => void;
  openEditList: (list: VGenSavedListSummary) => void;
  removeItemFromList: (params: {
    readonly listId: string;
    readonly kind: VGenListItemKind;
    readonly itemId: string;
  }) => Promise<boolean>;
  confirmDeleteList: (list: VGenSavedListSummary, onDeleted?: () => void) => void;
}

const SavedListsContext = createContext<SavedListsContextValue | null>(null);

export function SavedListPickerProvider({ children }: { readonly children: React.ReactNode }) {
  const router = useRouter();
  const { palette } = useTheme();
  const { isSignedIn } = useAuth();
  const client = useVGenClient();
  const queryClient = useQueryClient();

  const listsQuery = useSavedLists();
  const lists = listsQuery.data ?? [];

  // Save-to-list modal state
  const [saveTarget, setSaveTarget] = useState<SaveTargetItem | null>(null);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [busyListId, setBusyListId] = useState<string | null>(null);
  const [inlineCreating, setInlineCreating] = useState(false);
  const [inlineName, setInlineName] = useState('');
  const [inlineVisibility, setInlineVisibility] = useState<VGenListVisibility>('PRIVATE');
  const [submittingInline, setSubmittingInline] = useState(false);

  // Create / Edit standalone list modal state
  const [editorMode, setEditorMode] = useState<'create' | 'edit' | null>(null);
  const [editingList, setEditingList] = useState<VGenSavedListSummary | null>(null);
  const [editorName, setEditorName] = useState('');
  const [editorVisibility, setEditorVisibility] = useState<VGenListVisibility>('PRIVATE');
  const [savingEditor, setSavingEditor] = useState(false);

  // Optimistic local overrides for bookmark highlight state
  const [optimisticSaved, setOptimisticSaved] = useState<Record<string, boolean>>({});

  const itemListIdsQuery = useItemSavedListIds(
    saveTarget?.kind ?? null,
    saveTarget?.itemId ?? null,
  );

  // Sync checked checkboxes whenever server list IDs arrive for the open target
  useEffect(() => {
    if (!saveTarget) return;
    if (itemListIdsQuery.data) {
      setCheckedIds(new Set(itemListIdsQuery.data));
      return;
    }
    // Immediate seed from cached lists while `/service-list-ids` loads
    const seeded = new Set<string>();
    for (const l of lists) {
      if (saveTarget.kind === 'service' && l.serviceIds.includes(saveTarget.itemId)) {
        seeded.add(l.id);
      } else if (saveTarget.kind === 'product' && l.productIds.includes(saveTarget.itemId)) {
        seeded.add(l.id);
      }
    }
    setCheckedIds(seeded);
  }, [saveTarget, itemListIdsQuery.data, lists]);

  const savedKeys = useMemo(() => {
    const set = new Set<string>();
    for (const l of lists) {
      for (const sid of l.serviceIds) set.add(`service:${sid}`);
      for (const pid of l.productIds) set.add(`product:${pid}`);
    }
    return set;
  }, [lists]);

  const invalidateListQueries = useCallback(
    async (listId?: string, target?: { kind: VGenListItemKind; itemId: string }) => {
      const tasks: Promise<unknown>[] = [
        queryClient.invalidateQueries({ queryKey: ['vgen', 'account', 'saved-lists'] }),
      ];
      if (listId) {
        tasks.push(
          queryClient.invalidateQueries({
            queryKey: ['vgen', 'account', 'saved-list-items', listId],
          }),
        );
      } else {
        tasks.push(
          queryClient.invalidateQueries({ queryKey: ['vgen', 'account', 'saved-list-items'] }),
        );
      }
      if (target) {
        tasks.push(
          queryClient.invalidateQueries({
            queryKey: ['vgen', 'account', 'item-list-ids', target.kind, target.itemId],
          }),
        );
      }
      await Promise.all(tasks);
    },
    [queryClient],
  );

  const isItemSaved = useCallback(
    (kind: VGenListItemKind, itemId: string): boolean => {
      if (!isSignedIn) return false;
      const key = `${kind}:${itemId}`;
      if (key in optimisticSaved) return optimisticSaved[key];
      return savedKeys.has(key);
    },
    [isSignedIn, optimisticSaved, savedKeys],
  );

  const openSaveToList = useCallback(
    (target: SaveTargetItem) => {
      if (!isSignedIn) {
        Alert.alert(
          'Sign in to VGen',
          'VGen bookmarks are saved to your account lists (public or private). Sign in to save items.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Sign in', onPress: () => router.push('/auth/login' as Href) },
          ],
        );
        return;
      }
      setInlineCreating(false);
      setInlineName('');
      setInlineVisibility('PRIVATE');
      setSaveTarget(target);
    },
    [isSignedIn, router],
  );

  const closeSaveModal = useCallback(() => {
    setSaveTarget(null);
    setInlineCreating(false);
    setInlineName('');
    setBusyListId(null);
  }, []);

  const handleToggleItemInList = useCallback(
    async (list: VGenSavedListSummary) => {
      if (!saveTarget || busyListId) return;
      const alreadyIn = checkedIds.has(list.id);
      const nextChecked = new Set(checkedIds);
      if (alreadyIn) nextChecked.delete(list.id);
      else nextChecked.add(list.id);

      setCheckedIds(nextChecked);
      setBusyListId(list.id);
      const itemKey = `${saveTarget.kind}:${saveTarget.itemId}`;
      setOptimisticSaved((prev) => ({ ...prev, [itemKey]: nextChecked.size > 0 }));

      try {
        if (alreadyIn) {
          await client.account.removeItemFromSavedList({
            listId: list.id,
            kind: saveTarget.kind,
            itemId: saveTarget.itemId,
          });
        } else {
          await client.account.addItemToSavedList({
            listId: list.id,
            kind: saveTarget.kind,
            itemId: saveTarget.itemId,
          });
        }
        await invalidateListQueries(list.id, saveTarget);
      } catch {
        // Roll back on failure
        setCheckedIds(checkedIds);
        setOptimisticSaved((prev) => ({ ...prev, [itemKey]: checkedIds.size > 0 }));
        Alert.alert('Could not update list', 'Please check your connection and try again.');
      } finally {
        setBusyListId(null);
      }
    },
    [busyListId, checkedIds, client, invalidateListQueries, saveTarget],
  );

  const handleCreateInlineList = useCallback(async () => {
    if (!saveTarget || submittingInline) return;
    const trimmed = inlineName.trim();
    if (!trimmed) return;
    setSubmittingInline(true);
    try {
      const created = await client.account.createSavedList({
        name: trimmed,
        visibility: inlineVisibility,
        serviceId: saveTarget.kind === 'service' ? saveTarget.itemId : undefined,
        productId: saveTarget.kind === 'product' ? saveTarget.itemId : undefined,
      });
      setCheckedIds((prev) => {
        const next = new Set(prev);
        next.add(created.id);
        return next;
      });
      const itemKey = `${saveTarget.kind}:${saveTarget.itemId}`;
      setOptimisticSaved((prev) => ({ ...prev, [itemKey]: true }));
      setInlineName('');
      setInlineCreating(false);
      await invalidateListQueries(created.id, saveTarget);
    } catch {
      Alert.alert('Could not create list', 'Please try again.');
    } finally {
      setSubmittingInline(false);
    }
  }, [client, inlineName, inlineVisibility, invalidateListQueries, saveTarget, submittingInline]);

  const openCreateList = useCallback(() => {
    if (!isSignedIn) {
      router.push('/auth/login' as Href);
      return;
    }
    setEditingList(null);
    setEditorName('');
    setEditorVisibility('PRIVATE');
    setEditorMode('create');
  }, [isSignedIn, router]);

  const openEditList = useCallback((list: VGenSavedListSummary) => {
    setEditingList(list);
    setEditorName(list.name);
    setEditorVisibility(list.visibility);
    setEditorMode('edit');
  }, []);

  const closeEditorModal = useCallback(() => {
    setEditorMode(null);
    setEditingList(null);
    setEditorName('');
  }, []);

  const handleSaveEditor = useCallback(async () => {
    const trimmed = editorName.trim();
    if (!trimmed || savingEditor) return;
    setSavingEditor(true);
    try {
      if (editorMode === 'create') {
        await client.account.createSavedList({
          name: trimmed,
          visibility: editorVisibility,
        });
        await invalidateListQueries();
      } else if (editorMode === 'edit' && editingList) {
        await client.account.updateSavedList({
          listId: editingList.id,
          name: trimmed,
          visibility: editorVisibility,
        });
        await invalidateListQueries(editingList.id);
      }
      closeEditorModal();
    } catch {
      Alert.alert('Could not save list', 'Please check your connection and try again.');
    } finally {
      setSavingEditor(false);
    }
  }, [
    client,
    closeEditorModal,
    editingList,
    editorMode,
    editorName,
    editorVisibility,
    invalidateListQueries,
    savingEditor,
  ]);

  const removeItemFromList = useCallback(
    async (params: {
      readonly listId: string;
      readonly kind: VGenListItemKind;
      readonly itemId: string;
    }): Promise<boolean> => {
      try {
        await client.account.removeItemFromSavedList(params);
        setOptimisticSaved((prev) => {
          const next = { ...prev };
          delete next[`${params.kind}:${params.itemId}`];
          return next;
        });
        await invalidateListQueries(params.listId, { kind: params.kind, itemId: params.itemId });
        return true;
      } catch {
        Alert.alert('Could not remove item', 'Please try again.');
        return false;
      }
    },
    [client, invalidateListQueries],
  );

  const confirmDeleteList = useCallback(
    (list: VGenSavedListSummary, onDeleted?: () => void) => {
      Alert.alert(
        `Delete "${list.name}"?`,
        'This permanently deletes the list from your VGen account.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: () => {
              void client.account
                .deleteSavedList(list.id)
                .then(async () => {
                  setOptimisticSaved({});
                  await invalidateListQueries();
                  onDeleted?.();
                })
                .catch(() => {
                  Alert.alert('Could not delete list', 'Please try again.');
                });
            },
          },
        ],
      );
    },
    [client, invalidateListQueries],
  );

  const value = useMemo<SavedListsContextValue>(
    () => ({
      lists,
      isLoadingLists: listsQuery.isLoading,
      isItemSaved,
      openSaveToList,
      openCreateList,
      openEditList,
      removeItemFromList,
      confirmDeleteList,
    }),
    [
      confirmDeleteList,
      isItemSaved,
      lists,
      listsQuery.isLoading,
      openCreateList,
      openEditList,
      openSaveToList,
      removeItemFromList,
    ],
  );

  return (
    <SavedListsContext.Provider value={value}>
      {children}

      {/* Save-to-VGen-List Picker Modal */}
      <Modal
        visible={saveTarget !== null}
        transparent
        animationType="slide"
        onRequestClose={closeSaveModal}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={closeSaveModal} />
          <View
            style={[
              styles.sheet,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: palette.text }]}>Save to VGen List</Text>
              <Pressable hitSlop={10} onPress={closeSaveModal}>
                <Ionicons name="close" size={22} color={palette.textMuted} />
              </Pressable>
            </View>

            {saveTarget && (
              <View
                style={[
                  styles.targetPreview,
                  { backgroundColor: palette.surfaceElevated, borderColor: palette.border },
                ]}
              >
                {saveTarget.imageUrl && !isVideoMediaUrl(saveTarget.imageUrl) ? (
                  <Image
                    source={{ uri: saveTarget.imageUrl }}
                    style={styles.targetThumb}
                    contentFit="cover"
                  />
                ) : (
                  <View style={[styles.targetThumb, styles.targetThumbFallback]}>
                    <Ionicons
                      name={saveTarget.kind === 'product' ? 'bag-handle-outline' : 'brush-outline'}
                      size={18}
                      color={palette.textMuted}
                    />
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={[styles.targetTitle, { color: palette.text }]}>
                    {saveTarget.title}
                  </Text>
                  <Text style={[styles.targetMeta, { color: palette.textMuted }]}>
                    {saveTarget.kind === 'product' ? 'Shop Product' : 'Commission Service'} · Select
                    one or more lists
                  </Text>
                </View>
              </View>
            )}

            {listsQuery.isLoading || itemListIdsQuery.isLoading ? (
              <View style={styles.loaderRow}>
                <ActivityIndicator color={palette.accent} />
              </View>
            ) : (
              <ScrollView style={styles.listScroll} contentContainerStyle={styles.listScrollInner}>
                {lists.length === 0 ? (
                  <Text style={[styles.emptyHint, { color: palette.textMuted }]}>
                    You don&apos;t have any VGen lists yet. Create a public or private list below to
                    save this item.
                  </Text>
                ) : (
                  lists.map((list) => {
                    const checked = checkedIds.has(list.id);
                    const isBusy = busyListId === list.id;
                    const isPrivate = list.visibility === 'PRIVATE';
                    return (
                      <Pressable
                        key={list.id}
                        disabled={Boolean(busyListId)}
                        onPress={() => {
                          void handleToggleItemInList(list);
                        }}
                        style={({ pressed }) => [
                          styles.listRow,
                          {
                            backgroundColor: checked
                              ? palette.surfacePressed
                              : palette.surfaceElevated,
                            borderColor: checked ? palette.accent : palette.border,
                            opacity: pressed ? 0.88 : 1,
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.checkbox,
                            {
                              backgroundColor: checked ? palette.accent : 'transparent',
                              borderColor: checked ? palette.accent : palette.textMuted,
                            },
                          ]}
                        >
                          {isBusy ? (
                            <ActivityIndicator
                              size="small"
                              color={checked ? palette.accentText : palette.accent}
                            />
                          ) : checked ? (
                            <Ionicons name="checkmark" size={14} color={palette.accentText} />
                          ) : null}
                        </View>

                        <View style={{ flex: 1, gap: 2 }}>
                          <Text numberOfLines={1} style={[styles.listName, { color: palette.text }]}>
                            {list.name}
                          </Text>
                          <View style={styles.listMetaRow}>
                            <Ionicons
                              name={isPrivate ? 'lock-closed-outline' : 'globe-outline'}
                              size={11}
                              color={palette.textMuted}
                            />
                            <Text style={[styles.listMetaText, { color: palette.textMuted }]}>
                              {isPrivate ? 'Private' : 'Public'} · {list.itemCount}{' '}
                              {list.itemCount === 1 ? 'item' : 'items'}
                            </Text>
                          </View>
                        </View>
                      </Pressable>
                    );
                  })
                )}
              </ScrollView>
            )}

            {/* Inline Create New List */}
            {inlineCreating ? (
              <View
                style={[
                  styles.inlineBox,
                  { backgroundColor: palette.surfaceElevated, borderColor: palette.border },
                ]}
              >
                <TextInput
                  value={inlineName}
                  onChangeText={setInlineName}
                  placeholder="New list name..."
                  placeholderTextColor={palette.textMuted}
                  maxLength={250}
                  autoFocus
                  style={[
                    styles.input,
                    {
                      color: palette.text,
                      backgroundColor: palette.surface,
                      borderColor: palette.border,
                    },
                  ]}
                />
                <View style={styles.visRow}>
                  {(['PRIVATE', 'PUBLIC'] as const).map((vis) => {
                    const active = inlineVisibility === vis;
                    return (
                      <Pressable
                        key={vis}
                        onPress={() => setInlineVisibility(vis)}
                        style={[
                          styles.visPill,
                          {
                            backgroundColor: active ? palette.primary : palette.surface,
                            borderColor: active ? palette.primary : palette.border,
                          },
                        ]}
                      >
                        <Ionicons
                          name={vis === 'PRIVATE' ? 'lock-closed-outline' : 'globe-outline'}
                          size={13}
                          color={active ? palette.primaryText : palette.textSecondary}
                        />
                        <Text
                          style={[
                            styles.visText,
                            { color: active ? palette.primaryText : palette.textSecondary },
                          ]}
                        >
                          {vis === 'PRIVATE' ? 'Private' : 'Public'}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <View style={styles.inlineActions}>
                  <Pressable
                    onPress={() => setInlineCreating(false)}
                    style={[styles.cancelBtn, { borderColor: palette.border }]}
                  >
                    <Text style={[styles.cancelBtnText, { color: palette.textSecondary }]}>
                      Cancel
                    </Text>
                  </Pressable>
                  <Pressable
                    disabled={!inlineName.trim() || submittingInline}
                    onPress={() => {
                      void handleCreateInlineList();
                    }}
                    style={[
                      styles.submitBtn,
                      {
                        backgroundColor: palette.accent,
                        opacity: !inlineName.trim() || submittingInline ? 0.5 : 1,
                      },
                    ]}
                  >
                    {submittingInline ? (
                      <ActivityIndicator size="small" color={palette.accentText} />
                    ) : (
                      <Text style={[styles.submitBtnText, { color: palette.accentText }]}>
                        Create &amp; Save
                      </Text>
                    )}
                  </Pressable>
                </View>
              </View>
            ) : (
              <Pressable
                onPress={() => setInlineCreating(true)}
                style={[styles.newListBtn, { borderColor: palette.accent }]}
              >
                <Ionicons name="add-circle-outline" size={18} color={palette.accent} />
                <Text style={[styles.newListBtnText, { color: palette.accent }]}>
                  Create new list
                </Text>
              </Pressable>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Create / Edit Standalone VGen List Modal */}
      <Modal
        visible={editorMode !== null}
        transparent
        animationType="fade"
        onRequestClose={closeEditorModal}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.centerModalOverlay}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={closeEditorModal} />
          <View
            style={[
              styles.dialog,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: palette.text }]}>
                {editorMode === 'edit' ? 'Edit VGen List' : 'New VGen List'}
              </Text>
              <Pressable hitSlop={10} onPress={closeEditorModal}>
                <Ionicons name="close" size={22} color={palette.textMuted} />
              </Pressable>
            </View>

            <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>List name</Text>
            <TextInput
              value={editorName}
              onChangeText={setEditorName}
              placeholder="e.g. Dream VTuber Models"
              placeholderTextColor={palette.textMuted}
              maxLength={250}
              autoFocus
              style={[
                styles.input,
                {
                  color: palette.text,
                  backgroundColor: palette.surfaceElevated,
                  borderColor: palette.border,
                },
              ]}
            />

            <Text style={[styles.fieldLabel, { color: palette.textSecondary, marginTop: 4 }]}>
              Visibility
            </Text>
            <View style={styles.visRow}>
              {(['PUBLIC', 'PRIVATE'] as const).map((vis) => {
                const active = editorVisibility === vis;
                return (
                  <Pressable
                    key={vis}
                    onPress={() => setEditorVisibility(vis)}
                    style={[
                      styles.visCard,
                      {
                        backgroundColor: active ? palette.surfacePressed : palette.surfaceElevated,
                        borderColor: active ? palette.accent : palette.border,
                      },
                    ]}
                  >
                    <Ionicons
                      name={vis === 'PUBLIC' ? 'globe-outline' : 'lock-closed-outline'}
                      size={18}
                      color={active ? palette.accent : palette.textSecondary}
                    />
                    <Text style={[styles.visCardTitle, { color: palette.text }]}>
                      {vis === 'PUBLIC' ? 'Public' : 'Private'}
                    </Text>
                    <Text style={[styles.visCardSub, { color: palette.textMuted }]}>
                      {vis === 'PUBLIC' ? 'Visible on profile' : 'Only you can see'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.dialogFooter}>
              {editorMode === 'edit' && editingList && (
                <Pressable
                  onPress={() => {
                    const target = editingList;
                    closeEditorModal();
                    confirmDeleteList(target);
                  }}
                  style={[styles.deleteIconBtn, { borderColor: palette.danger }]}
                >
                  <Ionicons name="trash-outline" size={17} color={palette.danger} />
                </Pressable>
              )}
              <Pressable
                onPress={closeEditorModal}
                style={[styles.cancelBtn, { borderColor: palette.border }]}
              >
                <Text style={[styles.cancelBtnText, { color: palette.textSecondary }]}>Cancel</Text>
              </Pressable>
              <Pressable
                disabled={!editorName.trim() || savingEditor}
                onPress={() => {
                  void handleSaveEditor();
                }}
                style={[
                  styles.submitBtn,
                  {
                    backgroundColor: palette.accent,
                    opacity: !editorName.trim() || savingEditor ? 0.5 : 1,
                  },
                ]}
              >
                {savingEditor ? (
                  <ActivityIndicator size="small" color={palette.accentText} />
                ) : (
                  <Text style={[styles.submitBtnText, { color: palette.accentText }]}>
                    {editorMode === 'edit' ? 'Save Changes' : 'Create List'}
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SavedListsContext.Provider>
  );
}

export function useVGenSavedLists(): SavedListsContextValue {
  const ctx = useContext(SavedListsContext);
  if (!ctx) {
    throw new Error('useVGenSavedLists must be used inside SavedListPickerProvider');
  }
  return ctx;
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(8, 9, 16, 0.72)',
    justifyContent: 'flex-end',
  },
  centerModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(8, 9, 16, 0.72)',
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
  },
  sheet: {
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    borderWidth: 1,
    borderBottomWidth: 0,
    padding: SPACING.lg,
    gap: SPACING.md,
    maxHeight: '82%',
  },
  dialog: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: '900',
  },
  targetPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  targetThumb: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.sm,
  },
  targetThumbFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  targetTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  targetMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  loaderRow: {
    paddingVertical: SPACING.xl,
    alignItems: 'center',
  },
  listScroll: {
    maxHeight: 280,
  },
  listScrollInner: {
    gap: 8,
  },
  emptyHint: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
    paddingVertical: SPACING.md,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listName: {
    fontSize: 14,
    fontWeight: '800',
  },
  listMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  listMetaText: {
    fontSize: 11,
    fontWeight: '600',
  },
  newListBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 12,
    borderRadius: RADIUS.pill,
    borderWidth: 1.5,
  },
  newListBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
  inlineBox: {
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    gap: SPACING.sm,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    fontSize: 14,
  },
  visRow: {
    flexDirection: 'row',
    gap: 8,
  },
  visPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  visText: {
    fontSize: 12,
    fontWeight: '700',
  },
  visCard: {
    flex: 1,
    padding: SPACING.sm + 2,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    alignItems: 'center',
    gap: 3,
  },
  visCardTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  visCardSub: {
    fontSize: 10,
  },
  inlineActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  dialogFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: SPACING.sm,
  },
  deleteIconBtn: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  submitBtn: {
    flex: 1.4,
    paddingVertical: 11,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnText: {
    fontSize: 13,
    fontWeight: '900',
  },
});
