import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Modal, PanResponder, Pressable, Text, TextInput, View, StyleProp, ViewStyle } from 'react-native';
import { Pencil, Trash2, X } from 'lucide-react-native';

type DeleteTask = { name: string; action: () => void; edit?: () => void };
type TypedTask = { name: string; kind: 'category' | 'playlist' | 'folder'; permanent?: boolean; action: () => Promise<void> };
interface DeleteInteractions {
  arm: (task: DeleteTask) => void;
  clear: () => void;
  overTarget: (y: number) => boolean;
  drop: () => void;
  moveGhost: (x: number, y: number) => void;
  stopGhost: () => void;
  confirmTyped: (task: TypedTask) => void;
  armedName: string | null;
  hovering: boolean;
}
const Context = createContext<DeleteInteractions | undefined>(undefined);
export function useDeleteInteractions() {
  const value = useContext(Context);
  if (!value) throw new Error('DeleteInteractionProvider is required.');
  return value;
}

export function DeleteInteractionProvider({ children }: React.PropsWithChildren) {
  const [armed, setArmed] = useState<DeleteTask | null>(null);
  const [hover, setHover] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [ghost] = useState(() => new Animated.ValueXY());
  const draggingRef = useRef(false);
  const [task, setTask] = useState<TypedTask | null>(null);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const armedRef = useRef<DeleteTask | null>(null);
  const target = useRef<React.ComponentRef<typeof View> | null>(null);
  const bounds = useRef({ top: 0, bottom: 0 });
  const hoverRef = useRef(false);
  const arm = useCallback((next: DeleteTask) => {
    armedRef.current = next; hoverRef.current = false; setHover(false); setArmed(next);
  }, []);
  const clear = useCallback(() => {
    armedRef.current = null; hoverRef.current = false; setArmed(null); setHover(false);
    draggingRef.current = false; setDragging(false);
  }, []);
  const moveGhost = useCallback((x: number, y: number) => {
    ghost.setValue({ x: Math.max(0, x - 90), y: Math.max(0, y - 56) });
    if (!draggingRef.current) { draggingRef.current = true; setDragging(true); }
  }, [ghost]);
  const stopGhost = useCallback(() => { draggingRef.current = false; setDragging(false); }, []);
  const overTarget = useCallback((y: number) => {
    const { top, bottom } = bounds.current;
    const over = Boolean(armedRef.current && bottom > top && y >= top - 12 && y <= bottom + 12);
    if (over !== hoverRef.current) { hoverRef.current = over; setHover(over); }
    return over;
  }, []);
  const drop = useCallback(() => {
    const action = armedRef.current?.action;
    clear();
    action?.();
  }, [clear]);
  const editArmed = useCallback(() => {
    const edit = armedRef.current?.edit;
    clear();
    edit?.();
  }, [clear]);
  const confirmTyped = useCallback((next: TypedTask) => {
    clear(); setTyped(''); setError(''); setTask(next);
  }, [clear]);
  const value = useMemo(() => ({ arm, clear, overTarget, drop, confirmTyped, moveGhost, stopGhost,
    armedName: armed?.name ?? null, hovering: hover }),
    [arm, clear, overTarget, drop, confirmTyped, moveGhost, stopGhost, armed, hover]);
  const submit = async () => {
    if (!task || typed !== task.name || busy) return;
    setBusy(true); setError('');
    try { await task.action(); setTask(null); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not delete. Please try again.'); }
    finally { setBusy(false); }
  };
  return (
    <Context.Provider value={value}>
      <View style={{ flex: 1 }}>
        {children}
        {armed ? (
          <View pointerEvents="box-none" style={{ position: 'absolute', top: 55, left: 20, right: 20, zIndex: 10000, elevation: 20, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View ref={target} collapsable={false}
              style={{ flex: 1 }}
              onLayout={() => target.current?.measure((_x, _y, _w, h, _px, py) => { bounds.current = { top: py, bottom: py + h }; })}
              className={'flex-row items-center rounded-2xl border px-4 py-3 ' + (hover ? 'border-rose-300 bg-rose-800' : 'border-rose-400/60 bg-void')}>
              <Pressable onPress={drop} className="flex-1 flex-row items-center">
                <Trash2 size={20} color="#FDA4AF" />
                <View className="ml-3 flex-1">
                  <Text className="font-sans-bold text-sm text-ivory">{hover ? 'Release to delete' : 'Drag here to delete'}</Text>
                  <Text numberOfLines={1} className="font-sans text-xs text-mist">{armed.name} · Tap to delete</Text>
                </View>
              </Pressable>
              <Pressable onPress={clear} accessibilityLabel="Cancel drag" className="p-2"><X size={17} color="#A9B3CA" /></Pressable>
            </View>
            {armed.edit ? (
              <Pressable onPress={editArmed} accessibilityRole="button" accessibilityLabel={'Edit ' + armed.name}
                className="h-12 w-12 items-center justify-center rounded-2xl border border-crimson/50 bg-void">
                <Pencil size={19} color="#C2B5FF" />
              </Pressable>
            ) : null}
          </View>
        ) : null}
        {armed && dragging ? (
          <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, zIndex: 10001,
            elevation: 22, transform: ghost.getTranslateTransform() }}
            className="flex-row items-center rounded-full border border-white/25 bg-elevated px-4 py-2.5">
            <Text numberOfLines={1} style={{ maxWidth: 150 }} className="font-sans-bold text-xs text-ivory">{armed.name}</Text>
          </Animated.View>
        ) : null}
        <Modal visible={Boolean(task)} transparent animationType="fade" onRequestClose={() => { if (!busy) setTask(null); }}>
          <View className="flex-1 justify-center bg-black/75 px-5">
            <View className="rounded-3xl border border-white/15 bg-void p-5">
              <View className="mb-3 flex-row items-center justify-between">
                <Text className="font-sans-bold text-xl text-ivory">Delete {task?.kind}?</Text>
                <Pressable onPress={() => setTask(null)} disabled={busy} accessibilityLabel="Cancel deletion" className="rounded-full bg-card p-2">
                  <X size={18} color="#A9B3CA" />
                </Pressable>
              </View>
              <Text className="font-sans text-sm text-mist">
                {task?.permanent ? 'This will permanently remove the item. Type its name to confirm.' : 'This item will move to Trash. Type its name to confirm.'}
              </Text>
              <Text selectable className="mb-3 mt-2 font-sans-bold text-base text-ivory">{task?.name}</Text>
              <TextInput value={typed} onChangeText={setTyped} autoCapitalize="none" autoCorrect={false}
                placeholder="Enter the name" placeholderTextColor="#8290AA"
                className="mb-3 rounded-xl border border-white/15 bg-card px-4 py-3 font-sans text-sm text-ivory" />
              {error ? <Text className="mb-3 font-sans text-xs text-rose-300">{error}</Text> : null}
              <Pressable onPress={() => void submit()} disabled={busy || typed !== task?.name}
                className={'items-center rounded-xl py-3.5 ' + (typed === task?.name ? 'bg-rose-700' : 'bg-card')}>
                {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text className="font-sans-bold text-sm text-white">Confirm delete</Text>}
              </Pressable>
            </View>
          </View>
        </Modal>
      </View>
    </Context.Provider>
  );
}

// Native modals sit above the app's drop target, so mirror it inside the player modal.
export function ModalDeleteTarget() {
  const { armedName, hovering, drop, clear } = useDeleteInteractions();
  if (!armedName) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: 55, left: 20, right: 20, zIndex: 10000, elevation: 20 }}>
      <View className={'flex-row items-center rounded-2xl border px-4 py-3 ' + (hovering ? 'border-rose-300 bg-rose-800' : 'border-rose-400/60 bg-void')}>
        <Pressable onPress={drop} className="flex-1 flex-row items-center">
          <Trash2 size={20} color="#FDA4AF" />
          <Text className="ml-3 flex-1 font-sans-bold text-sm text-ivory">{hovering ? 'Release to delete' : 'Drag here to delete'}</Text>
        </Pressable>
        <Pressable onPress={clear} accessibilityLabel="Cancel drag" className="p-2"><X size={17} color="#A9B3CA" /></Pressable>
      </View>
    </View>
  );
}

type HoldableProps = React.ComponentProps<typeof Pressable> & {
  itemName: string; onDelete?: () => void; onEdit?: () => void;
  dragCard?: boolean; containerStyle?: StyleProp<ViewStyle>;
};
export function Holdable({ itemName, onDelete, onEdit, dragCard, containerStyle, onPress, children, ...props }: HoldableProps) {
  const { arm, clear, overTarget, drop, moveGhost, stopGhost } = useDeleteInteractions();
  const armed = useRef(false);
  const [moving, setMoving] = useState(false);
  const [pan] = useState(() => new Animated.ValueXY());
  // Gesture callbacks read the ref only when a touch event occurs.
  // eslint-disable-next-line react-hooks/refs
  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponderCapture: () => { armed.current = false; return false; },
    onMoveShouldSetPanResponderCapture: (_event, g) => armed.current && (Math.abs(g.dx) > 5 || Math.abs(g.dy) > 5),
    onPanResponderGrant: () => { if (dragCard) setMoving(true); },
    onPanResponderMove: (_event, g) => {
      pan.setValue({ x: dragCard ? g.dx : g.dx * 0.5, y: g.dy });
      if (!dragCard) moveGhost(g.moveX, g.moveY);
      overTarget(g.moveY);
    },
    onPanResponderRelease: (_event, g) => {
      if (overTarget(g.moveY)) drop();
      stopGhost();
      setMoving(false);
      armed.current = false;
      Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: true, friction: 8 }).start();
    },
    onPanResponderTerminate: () => {
      armed.current = false; setMoving(false); clear();
      Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: true, friction: 8 }).start();
    },
  }), [pan, overTarget, drop, clear, moveGhost, stopGhost, dragCard]);
  return (
    <Animated.View {...responder.panHandlers} style={[containerStyle, { transform: pan.getTranslateTransform() }, moving && { zIndex: 100, elevation: 12 }]}>
      <Pressable {...props} onLongPress={onDelete ? () => { armed.current = true; arm({ name: itemName, action: onDelete, edit: onEdit }); } : undefined}
        accessibilityActions={onDelete ? [{ name: 'showDelete', label: 'Show actions' }] : undefined}
        onAccessibilityAction={onDelete ? (event) => {
          if (event.nativeEvent.actionName === 'showDelete') arm({ name: itemName, action: onDelete, edit: onEdit });
        } : undefined}
        delayLongPress={350} onPress={(event) => { if (!armed.current) { clear(); onPress?.(event); } armed.current = false; }}>
        {children}
      </Pressable>
    </Animated.View>
  );
}
