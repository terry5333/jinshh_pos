'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePathname } from 'next/navigation';
import { applyVoucher, voucherIssue } from './voucherRules';
import { hasTodayShift } from './businessDay';
import { storeFingerprint } from './storeFingerprint';
import { hashPattern } from './crypto';
import {
  deleteStoreTenantRemote,
  isFirebaseConfigured,
  pushPlatformMetaRemote,
  pushPosStateRemote,
  pushStoreTenantRemote,
  subscribeAllStoresRemote,
  subscribePlatformMetaRemote,
} from './firebase';
import {
  buildDailyReportFlexMessage,
  buildLowStockFlexMessage,
  buildReceiptFlexMessage,
} from './lineFlex';
import {
  createInitialPlatformState,
  createInitialSeedState,
  createStoreTenantSeed,
  DEFAULT_STORE_ID,
  INITIAL_SETTINGS,
} from './seedData';
import type {
  ShiftRecord,
  AuditAction,
  AuditLog,
  BrandNewsItem,
  Category,
  DiningTable,
  DiscountConfig,
  Employee,
  EmployeeRole,
  GiftVoucher,
  HeldOrder,
  LineMessagePreview,
  Member,
  ModifierGroup,
  Order,
  OrderItem,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PlatformDatabaseState,
  PointTransaction,
  PosDatabaseState,
  Product,
  StoreLineConfig,
  StoreSettings,
  StoreTenant,
  VoucherTemplate,
} from '@/types/pos';

const STORAGE_KEY = 'warmpos_platform_v4';
const ACTIVE_STORE_KEY = 'warmpos_active_store_id_v4';
const SESSION_EMP_KEY = 'warmpos_active_employee_id';
const CHANNEL_NAME = 'warmpos_platform_sync_v4';
const RESERVED_FIRST_SEGMENTS = new Set(['admin', 'pos', 'kds', 'setting', 'liff', 'api', '']);

interface CheckoutPayload {
  type: OrderType;
  tableNo: string;
  items: OrderItem[];
  discountConfig: DiscountConfig;
  memberPhone?: string;
  memberName?: string;
  pointsToRedeem: number;
  appliedVoucherId?: string;
  paymentMethod: PaymentMethod;
  cashReceived?: number;
  paid?: boolean;
  source?: 'pos' | 'phone';
  customerName?: string;
  customerPhone?: string;
}

interface CheckoutResult {
  order: Order;
  linePreview: LineMessagePreview | null;
  lowStockTriggered: Product[];
}

interface PosContextValue {
  platform: PlatformDatabaseState;
  stores: StoreTenant[];
  activeStoreId: string;
  activeStore: StoreTenant | null;
  storeNotFound: boolean;
  setActiveStoreId: (storeId: string) => void;
  db: PosDatabaseState;
  hydrated: boolean;
  remoteReady: boolean;
  syncError: string | null;
  retryStoreSync: () => void;
  syncMode: 'firebase' | 'local';
  syncAllLocalStoresToRemote: () => Promise<void>;
  currentEmployee: Employee | null;
  lowStockProducts: Product[];
  unlockWithPattern: (pattern: string) => Employee | null;
  unlockWithPin: (pin: string, verifyOnly?: boolean) => Employee | null;
  verifyManagerPattern: (pattern: string) => Employee | null;
  logCashDrawerOpen: (actor: Employee) => void;
  lockSystem: () => void;
  createStoreTenant: (input: {
    id: string;
    storeName: string;
    storeCode: string;
    password: string;
  }) => StoreTenant;
  deleteStoreTenant: (storeId: string) => void;
  updateStoreMeta: (
    storeId: string,
    patch: { storeCode?: string; password?: string; onboardingCompleted?: boolean }
  ) => void;
  updateStoreLineConfig: (storeId: string, patch: Partial<StoreLineConfig>) => void;
  updateStoreFloorplan: (tables: DiningTable[], actor?: Employee) => void;
  updateBrandNews: (news: BrandNewsItem[]) => void;
  verifyStoreOnboardingLogin: (storeId: string, storeCode: string, password: string) => boolean;
  completeStoreOnboarding: (payload: {
    manager: {
      name: string;
      title: string;
      pin: string;
      pattern: string;
      lineUserId?: string;
      lineBindCode?: string;
    };
    staff: Array<{
      name: string;
      title: string;
      pin: string;
      pattern: string;
      lineUserId?: string;
      lineBindCode?: string;
    }>;
    hardware: {
      kdsEnabled: boolean;
      printerEnabled: boolean;
      printerName?: string;
      cashDrawerEnabled: boolean;
    };
  }) => void;
  updateEmployeeDetails: (
    employeeId: string,
    patch: Partial<Pick<Employee, 'name' | 'title' | 'lineUserId' | 'lineDisplayName' | 'pinHash' | 'patternHash' | 'active'>>
  ) => void;
  saveShift: (shift: ShiftRecord) => void;
  reviseDineOrder: (id: string, items: OrderItem[], discount: DiscountConfig, points: number) => Order | undefined;
  checkoutOrder: (payload: CheckoutPayload) => Promise<CheckoutResult>;
  submitLiffOrder: (payload: {
    tableNo: string;
    type: OrderType;
    items: OrderItem[];
    memberPhone?: string;
    memberName?: string;
    lineUserId?: string;
    pickupAt?: number;
    needsUtensils?: boolean;
    takeoutAnswers?: { question: string; answer: string }[];
    voucherId?: string;
  }) => Promise<Order>;
  redeemProductWithPoints: (payload: {
    product: Product;
    memberId: string;
  }) => Promise<Order>;
  holdOrder: (payload: {
    label: string;
    type: OrderType;
    tableNo: string;
    items: OrderItem[];
    discountConfig: DiscountConfig;
    memberPhone?: string;
  }) => HeldOrder;
  deleteHeldOrder: (heldId: string) => void;
  updateOrderStatus: (orderId: string, status: OrderStatus) => void;
  markOrderPaid: (
    orderId: string,
    paymentMethod: PaymentMethod,
    cashReceived?: number,
    membership?: { phone: string; name?: string; voucherId?: string }
  ) => void;
  voidOrder: (orderId: string, reason: string, manager: Employee) => void;
  updateProduct: (
    productId: string,
    patch: Partial<
      Pick<
        Product,
        | 'name'
        | 'categoryId'
        | 'description'
        | 'price'
        | 'redeemPoints'
        | 'stock'
        | 'safetyStock'
        | 'available'
        | 'modifierGroupIds'
        | 'modifiers'
      >
    >,
    manager: Employee,
    auditAction?: AuditAction
  ) => void;
  createProduct: (
    input: {
      name: string;
      categoryId: string;
      description?: string;
      price: number;
      redeemPoints?: number;
      stock: number;
      safetyStock: number;
      modifierGroupIds: string[];
      available: boolean;
    },
    manager: Employee
  ) => Product;
  deleteProduct: (productId: string, manager: Employee) => void;
  upsertCategory: (
    input: { id?: string; name: string; sortOrder: number },
    manager: Employee
  ) => void;
  deleteCategory: (categoryId: string, manager: Employee) => void;
  upsertModifierGroup: (group: ModifierGroup, manager: Employee) => void;
  deleteModifierGroup: (groupId: string, manager: Employee) => void;
  upsertTable: (table: DiningTable, manager: Employee) => void;
  deleteTable: (tableId: string, manager: Employee) => void;
  updateSettings: (patch: Partial<StoreSettings>, manager: Employee) => void;
  upsertVoucherTemplate: (
    input: Omit<VoucherTemplate, 'id' | 'createdAt'> & { id?: string },
    manager: Employee
  ) => VoucherTemplate;
  deleteVoucherTemplate: (templateId: string, manager: Employee) => void;
  issueVoucherToMembers: (
    templateId: string,
    memberIds: string[] | 'all',
    manager: Employee
  ) => number;
  revokeMemberVoucher: (memberId: string, voucherId: string, manager: Employee) => void;
  upsertMember: (
    input: { id?: string; phone: string; name: string; lineUserId?: string },
    manager?: Employee
  ) => Member;
  adjustMemberPoints: (
    memberId: string,
    delta: number,
    reason: string,
    manager: Employee
  ) => void;
  updateEmployeePattern: (
    employeeId: string,
    newPattern: string,
    manager: Employee
  ) => void;
  createEmployee: (
    input: {
      name: string;
      title: string;
      role: EmployeeRole;
      pattern: string;
      pin?: string;
      lineUserId?: string;
      lineBindCode?: string;
    },
    manager: Employee
  ) => void;
  lookupMemberByPhone: (phone: string) => Member | undefined;
  resolveProductModifiers: (product: Product) => ModifierGroup[];
  triggerDailyReportLine: (manager: Employee) => Promise<LineMessagePreview>;
  triggerLowStockLine: (manager?: Employee) => Promise<LineMessagePreview | null>;
  resetDemoData: () => void;
}

const PosContext = createContext<PosContextValue | null>(null);

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function appendAudit(
  logs: AuditLog[],
  actor: { id: string; name: string },
  action: AuditAction,
  targetId: string,
  detail: string
): AuditLog[] {
  const entry: AuditLog = {
    id: makeId('log'),
    staffId: actor.id,
    staffName: actor.name,
    action,
    targetId,
    detail,
    timestamp: Date.now(),
  };
  return [entry, ...logs].slice(0, 200);
}

function normalizePosState(raw: Partial<PosDatabaseState>): PosDatabaseState {
  return {
    shifts: Array.isArray(raw.shifts) ? raw.shifts : [],
    employees: Array.isArray(raw.employees) ? raw.employees : [],
    categories: Array.isArray(raw.categories) ? raw.categories : [],
    modifierTemplates: Array.isArray(raw.modifierTemplates)
      ? raw.modifierTemplates
      : [],
    products: Array.isArray(raw.products) ? raw.products : [],
    tables: Array.isArray(raw.tables)
      ? raw.tables.map((t, idx) => ({
          ...t,
          shape: t.shape ?? 'square',
          x: typeof t.x === 'number' ? t.x : 8 + (idx % 4) * 23,
          y: typeof t.y === 'number' ? t.y : 10 + Math.floor(idx / 4) * 30,
          width: typeof t.width === 'number' ? t.width : 17,
          height: typeof t.height === 'number' ? t.height : 22,
        }))
      : [],
    settings: raw.settings
      ? {
          ...INITIAL_SETTINGS,
          ...raw.settings,
          enabledPayments: {
            ...INITIAL_SETTINGS.enabledPayments,
            ...(raw.settings.enabledPayments ?? {}),
          },
          quickNotes: Array.isArray(raw.settings.quickNotes)
            ? raw.settings.quickNotes
            : [],
          voucherTemplates: Array.isArray(raw.settings.voucherTemplates)
            ? raw.settings.voucherTemplates
            : [],
        }
      : INITIAL_SETTINGS,
    orders: Array.isArray(raw.orders) ? raw.orders : [],
    heldOrders: Array.isArray(raw.heldOrders) ? raw.heldOrders : [],
    members: Array.isArray(raw.members) ? raw.members : [],
    pointTransactions: Array.isArray(raw.pointTransactions)
      ? raw.pointTransactions
      : [],
    auditLogs: Array.isArray(raw.auditLogs) ? raw.auditLogs : [],
    linePreviews: Array.isArray(raw.linePreviews) ? raw.linePreviews : [],
    orderSequence: typeof raw.orderSequence === 'number' ? raw.orderSequence : 1,
  };
}

function reuseUnchangedMenu(previous: PosDatabaseState, next: PosDatabaseState): PosDatabaseState {
  const same = <T,>(a: T, b: T): T => JSON.stringify(a) === JSON.stringify(b) ? a : b;
  const previousProducts = new Map(previous.products.map((p) => [p.id, p]));
  const products = same(previous.products, next.products.map((p) => {
    const old = previousProducts.get(p.id);
    return old ? same(old, p) : p;
  }));
  return { ...next, products, categories: same(previous.categories, next.categories),
    modifierTemplates: same(previous.modifierTemplates, next.modifierTemplates),
    tables: same(previous.tables, next.tables), settings: same(previous.settings, next.settings),
    members: same(previous.members, next.members), orders: same(previous.orders, next.orders) };
}

function normalizeStoreTenant(raw: Partial<StoreTenant>, fallbackId: string): StoreTenant {
  const id = raw.id || fallbackId;
  return {
    id,
    storeCode: raw.storeCode || id.toUpperCase().slice(0, 6),
    storePasswordHash: raw.storePasswordHash || hashPattern('1234'),
    storePasswordHint: raw.storePasswordHint ?? '',
    onboardingCompleted:
      typeof raw.onboardingCompleted === 'boolean' ? raw.onboardingCompleted : false,
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
    lineConfig: {
      channelId: raw.lineConfig?.channelId ?? '',
      channelSecret: raw.lineConfig?.channelSecret ?? '',
      channelAccessToken: raw.lineConfig?.channelAccessToken ?? '',
      liffId: raw.lineConfig?.liffId ?? '',
      oaBasicId: raw.lineConfig?.oaBasicId ?? '',
      managerLineUserId: raw.lineConfig?.managerLineUserId ?? '',
      preBindRichMenuId: raw.lineConfig?.preBindRichMenuId,
      postBindRichMenuId: raw.lineConfig?.postBindRichMenuId,
      preBindRichMenuJson: raw.lineConfig?.preBindRichMenuJson,
      postBindRichMenuJson: raw.lineConfig?.postBindRichMenuJson,
      preBindImageDataUrl: raw.lineConfig?.preBindImageDataUrl,
      postBindImageDataUrl: raw.lineConfig?.postBindImageDataUrl,
      richMenuSyncedAt: raw.lineConfig?.richMenuSyncedAt,
    },
    brandNews: Array.isArray(raw.brandNews) ? raw.brandNews : [],
    db: normalizePosState(raw.db ?? {}),
  };
}

function normalizePlatformState(raw: Partial<PlatformDatabaseState>): PlatformDatabaseState {
  const storesMap: Record<string, StoreTenant> = {};
  if (raw.stores && typeof raw.stores === 'object') {
    for (const [k, v] of Object.entries(raw.stores)) {
      if (v) {
        storesMap[k] = normalizeStoreTenant(v, k);
      }
    }
  }
  const keys = Object.keys(storesMap);
  if (keys.length === 0) {
    return {
      stores: {},
      defaultStoreId: '',
      updatedAt: Date.now(),
    };
  }
  const defaultId =
    raw.defaultStoreId && storesMap[raw.defaultStoreId]
      ? raw.defaultStoreId
      : keys[0];
  return {
    stores: storesMap,
    defaultStoreId: defaultId,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
  };
}

export function calculateOrderTotals(
  items: OrderItem[],
  discountConfig: DiscountConfig,
  pointsToRedeem: number,
  earnPerAmount = 30,
  redeemValue = 1
) {
  const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
  let discount = 0;
  if (discountConfig.type === 'comp') {
    discount = subtotal;
  } else if (discountConfig.type === 'percent' && discountConfig.value > 0) {
    discount = Math.round(subtotal * (Math.min(100, discountConfig.value) / 100));
  } else if (discountConfig.type === 'fixed' && discountConfig.value > 0) {
    discount = Math.min(subtotal, Math.round(discountConfig.value));
  }
  const afterDiscount = Math.max(0, subtotal - discount);
  const safeRedeemValue = Math.max(1, redeemValue);
  const maxPointsUsable = Math.floor(afterDiscount / safeRedeemValue);
  const pointsUsed = Math.min(maxPointsUsable, Math.max(0, Math.floor(pointsToRedeem)));
  const pointsDiscountAmount = pointsUsed * safeRedeemValue;
  const total = Math.max(0, afterDiscount - pointsDiscountAmount);
  const safeEarnPer = Math.max(1, earnPerAmount);
  const pointsEarned = Math.floor(total / safeEarnPer);
  return { subtotal, discount, pointsUsed, pointsDiscountAmount, total, pointsEarned };
}

export function PosProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [platform, setPlatform] = useState<PlatformDatabaseState>(() =>
    createInitialPlatformState()
  );
  const [selectedStoreId, setSelectedStoreId] = useState<string>(DEFAULT_STORE_ID);
  const [hydrated, setHydrated] = useState(false);
  const [remoteReady, setRemoteReady] = useState(!isFirebaseConfigured());
  const [syncError, setSyncError] = useState<string | null>(null);
  const [currentEmployeeId, setCurrentEmployeeId] = useState<string | null>(null);
  const syncMode: 'firebase' | 'local' = isFirebaseConfigured() ? 'firebase' : 'local';
  const hasHandledInitialRemoteRef = useRef(false);
  const remoteStoreCache = useRef(new Map<string, { fingerprint: string; store: StoreTenant }>());
  const pendingStores = useRef(new Map<string, { store: StoreTenant; acknowledged: boolean; observed: boolean; failed: boolean }>());
  const storeWriteQueues = useRef(new Map<string, Promise<void>>());
  const customerRoute = Boolean(pathname && (pathname.endsWith('/liff') || pathname.endsWith('/liff-preview')));

  // Detect `/[storeId]/...` route automatically
  const routeStoreId = useMemo(() => {
    if (!pathname) return null;
    const first = pathname.split('/').filter(Boolean)[0] ?? '';
    if (!first || RESERVED_FIRST_SEGMENTS.has(first)) return null;
    return first;
  }, [pathname]);

  const firstStoreId = useMemo(() => Object.keys(platform.stores)[0] || '', [platform.stores]);
  const candidateStoreId = routeStoreId || selectedStoreId || platform.defaultStoreId;
  const activeStoreId = routeStoreId
    ? routeStoreId
    : platform.stores[candidateStoreId]
    ? candidateStoreId
    : firstStoreId;
  const activeStore = platform.stores[activeStoreId] ?? null;
  const storeNotFound = Boolean(hydrated && routeStoreId && !platform.stores[routeStoreId]);
  const db = useMemo(
    () => activeStore?.db ?? createInitialSeedState(),
    [activeStore]
  );

  const channelRef = useRef<BroadcastChannel | null>(null);
  const platformRef = useRef<PlatformDatabaseState>(platform);
  const activeStoreIdRef = useRef<string>(activeStoreId);
  activeStoreIdRef.current = activeStoreId;
  const dbRef = useRef<PosDatabaseState>(db);
  dbRef.current = db;

  const setActiveStoreId = useCallback((storeId: string) => {
    setSelectedStoreId(storeId);
    try {
      window.localStorage.setItem(ACTIVE_STORE_KEY, storeId);
    } catch {
      // ignore
    }
  }, []);

  const persistPendingStores = useCallback(() => {
    try {
      const stores = [...pendingStores.current.values()].map((entry) => entry.store);
      if (stores.length) window.sessionStorage.setItem(`${STORAGE_KEY}:pending`, JSON.stringify(stores));
      else window.sessionStorage.removeItem(`${STORAGE_KEY}:pending`);
    } catch { /* Session storage may be unavailable. */ }
  }, []);

  const queueStoreWrite = useCallback((store: StoreTenant) => {
    const entry = { store, acknowledged: false, observed: false, failed: false };
    pendingStores.current.set(store.id, entry);
    persistPendingStores();
    const previous = storeWriteQueues.current.get(store.id) ?? Promise.resolve();
    const write = previous.catch(() => undefined).then(() => pushStoreTenantRemote(store));
    storeWriteQueues.current.set(store.id, write);
    void write.then(() => {
      if (pendingStores.current.get(store.id) === entry) {
        entry.acknowledged = true;
        if (entry.observed) { pendingStores.current.delete(store.id); persistPendingStores(); }
      }
      if (![...pendingStores.current.values()].some((item) => item.failed)) setSyncError(null);
    }).catch((err) => {
      if (pendingStores.current.get(store.id) === entry) {
        entry.failed = true;
        setSyncError(err instanceof Error ? err.message : String(err));
      }
    }).finally(() => {
      if (storeWriteQueues.current.get(store.id) === write) storeWriteQueues.current.delete(store.id);
    });
  }, [persistPendingStores]);

  const retryStoreSync = useCallback(() => {
    if (![...pendingStores.current.values()].some((entry) => entry.failed)) {
      window.location.reload(); return;
    }
    for (const entry of [...pendingStores.current.values()]) {
      if (entry.failed) queueStoreWrite(entry.store);
    }
  }, [queueStoreWrite]);

  const applyExternalPlatform = useCallback((raw: Partial<PlatformDatabaseState>) => {
    const next = normalizePlatformState(raw);
    for (const [id, entry] of pendingStores.current) next.stores[id] = entry.store;
    platformRef.current = next;
    setPlatform(next);
  }, []);

  useEffect(() => {
    try {
      if (isFirebaseConfigured()) {
        const savedPending = JSON.parse(window.sessionStorage.getItem(`${STORAGE_KEY}:pending`) || '[]') as StoreTenant[];
        if (Array.isArray(savedPending)) for (const store of savedPending) {
          if (store?.id && store.db) pendingStores.current.set(store.id, { store, acknowledged: false, observed: false, failed: true });
        }
      }
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = normalizePlatformState(
          JSON.parse(saved) as Partial<PlatformDatabaseState>
        );
        for (const [id, entry] of pendingStores.current) parsed.stores[id] = entry.store;
        setPlatform(parsed);
        platformRef.current = parsed;
      } else {
        const seed = createInitialPlatformState();
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      }

      const savedStoreId = window.localStorage.getItem(ACTIVE_STORE_KEY);
      if (savedStoreId) {
        setSelectedStoreId(savedStoreId);
      }

      const savedEmp = window.sessionStorage.getItem(SESSION_EMP_KEY);
      if (savedEmp) {
        setCurrentEmployeeId(savedEmp);
      }
    } catch {
      // Fallback to seed state silently
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if ('BroadcastChannel' in window) {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      channelRef.current = ch;
      ch.onmessage = (event) => {
        if (event.data?.type === 'PLATFORM_UPDATE' && event.data.payload) {
          applyExternalPlatform(event.data.payload as Partial<PlatformDatabaseState>);
        }
      };
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          applyExternalPlatform(JSON.parse(e.newValue) as Partial<PlatformDatabaseState>);
        } catch {
          // ignore malformed external write
        }
      }
    };
    window.addEventListener('storage', onStorage);

    return () => {
      window.removeEventListener('storage', onStorage);
      channelRef.current?.close();
    };
  }, [applyExternalPlatform]);

  useEffect(() => {
    if (!hydrated || !isFirebaseConfigured()) return;
    for (const entry of [...pendingStores.current.values()]) {
      if (entry.failed) queueStoreWrite(entry.store);
    }
    const unsubStores = subscribeAllStoresRemote(
      (remoteStores) => {
        setRemoteReady(true);
        if (![...pendingStores.current.values()].some((entry) => entry.failed)) setSyncError(null);
        const keys = Object.keys(remoteStores);
        if (keys.length === 0) {
          if (pendingStores.current.size > 0) return;
          const localStores = Object.values(platformRef.current.stores);
          if (!hasHandledInitialRemoteRef.current && localStores.length > 0) {
            hasHandledInitialRemoteRef.current = true;
            for (const st of localStores) {
              queueStoreWrite(st);
            }
            void pushPlatformMetaRemote({
              defaultStoreId: platformRef.current.defaultStoreId || localStores[0].id,
              storeIds: localStores.map((s) => s.id),
              updatedAt: Date.now(),
            }).catch(() => undefined);
            return;
          }
          hasHandledInitialRemoteRef.current = true;
          const empty = {
            stores: {},
            defaultStoreId: '',
            updatedAt: Date.now(),
          };
          platformRef.current = empty;
          setPlatform(empty);
          return;
        }
        hasHandledInitialRemoteRef.current = true;
        {
          const prev = platformRef.current;
          const normalizedStores: Record<string, StoreTenant> = {};
          for (const [id, st] of Object.entries(remoteStores)) {
            const pending = pendingStores.current.get(id);
            if (pending) {
              if (storeFingerprint(st) === storeFingerprint(pending.store)) {
                pending.observed = true;
                if (pending.acknowledged) { pendingStores.current.delete(id); persistPendingStores(); }
              }
              normalizedStores[id] = pending.store;
              continue;
            }
            const fingerprint = JSON.stringify(st);
            const cached = remoteStoreCache.current.get(id);
            if (cached?.fingerprint === fingerprint) { normalizedStores[id] = cached.store; continue; }
            const normalized = normalizeStoreTenant(st, id);
            const previous = prev.stores[id];
            if (previous) normalized.db = reuseUnchangedMenu(previous.db, normalized.db);
            normalizedStores[id] = normalized;
            remoteStoreCache.current.set(id, { fingerprint, store: normalized });
          }
          for (const [id, pending] of pendingStores.current) {
            if (!normalizedStores[id]) normalizedStores[id] = pending.store;
          }
          for (const id of remoteStoreCache.current.keys()) if (!normalizedStores[id]) remoteStoreCache.current.delete(id);
          const nextDefault =
            normalizedStores[prev.defaultStoreId]
              ? prev.defaultStoreId
              : keys[0];
          const next: PlatformDatabaseState = {
            stores: normalizedStores,
            defaultStoreId: nextDefault,
            updatedAt: Date.now(),
          };
          platformRef.current = next;
          try {
            if (!customerRoute) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
          } catch {
            // ignore quota
          }
          setPlatform(next);
        }
      },
      (err) => {
        setRemoteReady(true);
        setSyncError(err.message);
        console.warn('Firestore stores sync warning:', err.message);
      }
    );

    const unsubMeta = subscribePlatformMetaRemote(
      (meta) => {
        if (meta.defaultStoreId) {
          const prev = platformRef.current;
          if (prev.stores[meta.defaultStoreId] && prev.defaultStoreId !== meta.defaultStoreId) {
            const next = { ...prev, defaultStoreId: meta.defaultStoreId };
            platformRef.current = next;
            setPlatform(next);
          }
        }
      },
      () => {
        // ignore optional meta warning
      }
    );

    return () => {
      unsubStores?.();
      unsubMeta?.();
    };
  }, [hydrated, customerRoute, queueStoreWrite, persistPendingStores]);

  const commitPlatform = useCallback(
    (
      updater: (prev: PlatformDatabaseState) => PlatformDatabaseState,
      changedStoreId?: string
    ) => {
      const next = updater(platformRef.current);
      platformRef.current = next;
      setPlatform(next);
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        channelRef.current?.postMessage({ type: 'PLATFORM_UPDATE', payload: next });
      } catch {
        // ignore storage errors
      }
      if (isFirebaseConfigured()) {
        if (changedStoreId && next.stores[changedStoreId]) {
          queueStoreWrite(next.stores[changedStoreId]);
          if (changedStoreId === next.defaultStoreId) {
            void pushPosStateRemote(next.stores[changedStoreId].db).catch(() => {
              // ignore mirror error
            });
          }
        }
        void pushPlatformMetaRemote({
          defaultStoreId: next.defaultStoreId,
          storeIds: Object.keys(next.stores),
          updatedAt: next.updatedAt,
        }).catch((err) => {
          setSyncError(err instanceof Error ? err.message : String(err));
        });
      }
      return next;
    },
    [queueStoreWrite]
  );

  const commitStore = useCallback(
    (storeId: string, updater: (prev: StoreTenant) => StoreTenant) => {
      let updatedStore: StoreTenant | null = null;
      commitPlatform((prev) => {
        const currentStore = prev.stores[storeId];
        if (!storeId || !currentStore) return prev;
        updatedStore = updater(currentStore);
        return {
          ...prev,
          stores: {
            ...prev.stores,
            [storeId]: updatedStore,
          },
          updatedAt: Date.now(),
        };
      }, storeId);
      return updatedStore as unknown as StoreTenant;
    },
    [commitPlatform]
  );

  const commitState = useCallback(
    (updater: (prev: PosDatabaseState) => PosDatabaseState) => {
      const sid = activeStoreIdRef.current;
      if (!sid || !platformRef.current.stores[sid]) return dbRef.current;
      const store = commitStore(sid, (prevStore) => ({
        ...prevStore,
        db: updater(prevStore.db),
      }));
      dbRef.current = store.db;
      return store.db;
    },
    [commitStore]
  );

  const saveShift = useCallback((shift: ShiftRecord) => {
    commitState((prev) => ({ ...prev, shifts: [shift, ...(prev.shifts ?? []).filter((s) => s.id !== shift.id)] }));
  }, [commitState]);

  const reviseDineOrder = useCallback((id: string, items: OrderItem[], discount: DiscountConfig, points: number) => {
    const next = commitState((prev) => {
      const order = prev.orders.find((o) => o.id === id);
      if (!order || order.type !== 'dine-in' || order.paid !== false || order.status === 'voided' || !items.length) return prev;
      const totals = calculateOrderTotals(items, discount, points, prev.settings.pointsEarnPerAmount, prev.settings.pointsRedeemValue);
      const quantities = new Map<string, number>();
      for (const item of order.items) quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity);
      for (const item of items) quantities.set(item.productId, (quantities.get(item.productId) ?? 0) - item.quantity);
      const productPoints = items.reduce((sum, item) => sum + (item.redeemWithPoints ?? 0), 0);
      const updated = { ...order, items, discountConfig: discount, subtotal: totals.subtotal, discount: totals.discount,
        total: totals.total, pointsUsed: productPoints + totals.pointsUsed, pointsEarned: totals.pointsEarned, updatedAt: Date.now() };
      const delta = updated.pointsEarned - order.pointsEarned - (updated.pointsUsed - order.pointsUsed);
      const member = prev.members.find((m) => m.id === order.memberId);
      return { ...prev, orders: prev.orders.map((o) => o.id === id ? updated : o),
        products: prev.products.map((p) => quantities.has(p.id) ? { ...p, stock: Math.max(0, p.stock + (quantities.get(p.id) ?? 0)) } : p),
        members: member ? prev.members.map((m) => m.id === member.id ? { ...m, points: Math.max(0, m.points + delta), totalSpent: Math.max(0, m.totalSpent + updated.total - order.total) } : m) : prev.members,
        pointTransactions: member && delta !== 0 ? [{ id: makeId('ptx'), memberId: member.id, delta, balanceAfter: Math.max(0, member.points + delta), reason: `調整桌單 #${order.orderNumber}`, orderNumber: order.orderNumber, createdAt: Date.now() }, ...prev.pointTransactions] : prev.pointTransactions };
    });
    return next.orders.find((o) => o.id === id && o.type === 'dine-in' && o.paid === false && o.status !== 'voided');
  }, [commitState]);

  const currentEmployee = useMemo(
    () => db.employees.find((e) => e.id === currentEmployeeId && e.active) ?? null,
    [db.employees, currentEmployeeId]
  );

  const lowStockProducts = useMemo(
    () => db.products.filter((p) => p.available && p.stock <= p.safetyStock),
    [db.products]
  );

  const resolveProductModifiers = useCallback((product: Product): ModifierGroup[] => {
    if (Array.isArray(product.modifierGroupIds) && product.modifierGroupIds.length > 0) {
      const map = new Map(dbRef.current.modifierTemplates.map((g) => [g.id, g]));
      const resolved = product.modifierGroupIds
        .map((id) => map.get(id))
        .filter((g): g is ModifierGroup => Boolean(g));
      if (resolved.length > 0) return resolved;
    }
    return product.modifiers || [];
  }, []);

  const unlockWithPattern = useCallback(
    (pattern: string): Employee | null => {
      const targetHash = hashPattern(pattern);
      const matched = dbRef.current.employees.find(
        (emp) => emp.active && emp.patternHash === targetHash
      );
      if (!matched) return null;

      const isSwitch = Boolean(currentEmployeeId && currentEmployeeId !== matched.id);
      setCurrentEmployeeId(matched.id);
      try {
        window.sessionStorage.setItem(SESSION_EMP_KEY, matched.id);
      } catch {
        // ignore
      }

      commitState((prev) => ({
        ...prev,
        auditLogs: appendAudit(
          prev.auditLogs,
          matched,
          isSwitch ? 'SHIFT_SWITCH' : 'LOGIN',
          matched.id,
          `${matched.name} (${matched.role === 'manager' ? '店長' : '店員'}) 完成圖形鎖驗證${isSwitch ? '並切換交班' : '登入系統'}`
        ),
      }));

      return matched;
    },
    [commitState, currentEmployeeId]
  );

  const unlockWithPin = useCallback(
    (pin: string, verifyOnly = false): Employee | null => {
      const targetHash = hashPattern(pin);
      const matched = dbRef.current.employees.find(
        (emp) => emp.active && emp.pinHash === targetHash
      );
      if (!matched) return null;
      if (verifyOnly) return matched;

      const isSwitch = Boolean(currentEmployeeId && currentEmployeeId !== matched.id);
      setCurrentEmployeeId(matched.id);
      try {
        window.sessionStorage.setItem(SESSION_EMP_KEY, matched.id);
      } catch {
        // ignore
      }

      commitState((prev) => ({
        ...prev,
        auditLogs: appendAudit(
          prev.auditLogs,
          matched,
          isSwitch ? 'SHIFT_SWITCH' : 'LOGIN',
          matched.id,
          `${matched.name} 使用 PIN 碼${isSwitch ? '切換交班' : '登入系統'}`
        ),
      }));

      return matched;
    },
    [commitState, currentEmployeeId]
  );

  const verifyManagerPattern = useCallback((pattern: string): Employee | null => {
    const targetHash = hashPattern(pattern);
    return (
      dbRef.current.employees.find(
        (emp) => emp.active && emp.patternHash === targetHash
      ) ?? null
    );
  }, []);

  const logCashDrawerOpen = useCallback(
    (actor: Employee) => {
      commitState((prev) => ({
        ...prev,
        auditLogs: appendAudit(
          prev.auditLogs,
          actor,
          'OPEN_CASH_DRAWER',
          'cash_drawer',
          `${actor.name} 驗證圖形鎖/PIN 後開啟電子錢櫃`
        ),
      }));
    },
    [commitState]
  );

  const createStoreTenant = useCallback(
    (input: {
      id: string;
      storeName: string;
      storeCode: string;
      password: string;
    }): StoreTenant => {
      const cleanId =
        input.id
          .toLowerCase()
          .replace(/[^a-z0-9-_]/g, '')
          .slice(0, 32) || `store-${Date.now().toString(36)}`;
      const uniqueId = platformRef.current.stores[cleanId]
        ? `${cleanId}-${Date.now().toString(36).slice(-4)}`
        : cleanId;
      const newStore = createStoreTenantSeed({
        id: uniqueId,
        storeName: input.storeName.trim() || '新門市',
        storeCode: input.storeCode.trim() || uniqueId.toUpperCase(),
        password: input.password.trim() || '1234',
        onboardingCompleted: false,
      });

      commitPlatform(
        (prev) => ({
          ...prev,
          stores: {
            ...prev.stores,
            [newStore.id]: newStore,
          },
          defaultStoreId: prev.defaultStoreId || newStore.id,
          updatedAt: Date.now(),
        }),
        newStore.id
      );

      setActiveStoreId(newStore.id);
      return newStore;
    },
    [commitPlatform, setActiveStoreId]
  );

  const deleteStoreTenant = useCallback(
    (storeId: string) => {
      commitPlatform((prev) => {
        const nextStores = { ...prev.stores };
        delete nextStores[storeId];
        const remainingIds = Object.keys(nextStores);
        return {
          ...prev,
          stores: nextStores,
          defaultStoreId:
            prev.defaultStoreId === storeId ? remainingIds[0] || '' : prev.defaultStoreId,
          updatedAt: Date.now(),
        };
      });
      if (isFirebaseConfigured()) {
        void deleteStoreTenantRemote(storeId).catch(() => undefined);
      }
      if (selectedStoreId === storeId) {
        const nextId =
          Object.keys(platformRef.current.stores).find((k) => k !== storeId) || '';
        setActiveStoreId(nextId);
      }
    },
    [commitPlatform, selectedStoreId, setActiveStoreId]
  );

  const updateStoreMeta = useCallback(
    (
      storeId: string,
      patch: { storeCode?: string; password?: string; onboardingCompleted?: boolean }
    ) => {
      commitStore(storeId, (prev) => ({
        ...prev,
        storeCode: patch.storeCode !== undefined ? patch.storeCode.trim().toUpperCase() : prev.storeCode,
        storePasswordHash:
          patch.password !== undefined && patch.password.trim()
            ? hashPattern(patch.password.trim())
            : prev.storePasswordHash,
        storePasswordHint:
          patch.password !== undefined && patch.password.trim()
            ? patch.password.trim()
            : prev.storePasswordHint,
        onboardingCompleted:
          patch.onboardingCompleted !== undefined
            ? patch.onboardingCompleted
            : prev.onboardingCompleted,
      }));
    },
    [commitStore]
  );

  const updateStoreLineConfig = useCallback(
    (storeId: string, patch: Partial<StoreLineConfig>) => {
      commitStore(storeId, (prev) => ({
        ...prev,
        lineConfig: {
          ...prev.lineConfig,
          ...patch,
        },
      }));
    },
    [commitStore]
  );

  const updateStoreFloorplan = useCallback(
    (tables: DiningTable[], actor?: Employee) => {
      const fallbackActor =
        actor ?? dbRef.current.employees[0] ?? { id: 'admin', name: '平台管理員' };
      commitState((prev) => ({
        ...prev,
        tables,
        auditLogs: appendAudit(
          prev.auditLogs,
          fallbackActor,
          'UPDATE_FLOORPLAN',
          'floorplan',
          `更新門市桌位平面圖（共 ${tables.length} 桌）`
        ),
      }));
    },
    [commitState]
  );

  const updateBrandNews = useCallback(
    (news: BrandNewsItem[]) => {
      const sid = activeStoreIdRef.current;
      commitStore(sid, (prev) => ({
        ...prev,
        brandNews: news,
      }));
    },
    [commitStore]
  );

  const verifyStoreOnboardingLogin = useCallback(
    (storeId: string, storeCode: string, password: string): boolean => {
      const st = platformRef.current.stores[storeId];
      if (!st) return false;
      const codeMatch =
        st.storeCode.trim().toUpperCase() === storeCode.trim().toUpperCase();
      const passMatch = st.storePasswordHash === hashPattern(password.trim());
      return codeMatch && passMatch;
    },
    []
  );

  const completeStoreOnboarding = useCallback(
    (payload: {
      manager: {
        name: string;
        title: string;
        pin: string;
        pattern: string;
        lineUserId?: string;
        lineBindCode?: string;
      };
      staff: Array<{
        name: string;
        title: string;
        pin: string;
        pattern: string;
        lineUserId?: string;
        lineBindCode?: string;
      }>;
      hardware: {
        kdsEnabled: boolean;
        printerEnabled: boolean;
        printerName?: string;
        cashDrawerEnabled: boolean;
      };
    }) => {
      const sid = activeStoreIdRef.current;
      const mgrEmp: Employee = {
        id: makeId('emp-mgr'),
        name: payload.manager.name.trim() || '門市店長',
        title: payload.manager.title.trim() || '門市店長',
        role: 'manager',
        patternHash: hashPattern(payload.manager.pattern),
        pinHash: hashPattern(payload.manager.pin),
        lineUserId: payload.manager.lineUserId,
        lineBindCode: payload.manager.lineBindCode || `MGR-${sid.toUpperCase()}`,
        isStoreManager: true,
        active: true,
      };
      const staffEmps: Employee[] = payload.staff.map((st, idx) => ({
        id: makeId(`emp-st-${idx}`),
        name: st.name.trim() || `店員 ${idx + 1}`,
        title: st.title.trim() || '門市夥伴',
        role: 'staff',
        patternHash: hashPattern(st.pattern),
        pinHash: hashPattern(st.pin),
        lineUserId: st.lineUserId,
        lineBindCode: st.lineBindCode || `EMP-${idx + 1}-${sid.toUpperCase()}`,
        isStoreManager: false,
        active: true,
      }));
      const employeesList = [mgrEmp, ...staffEmps];

      commitStore(sid, (prev) => ({
        ...prev,
        onboardingCompleted: true,
        lineConfig: payload.manager.lineUserId
          ? { ...prev.lineConfig, managerLineUserId: payload.manager.lineUserId }
          : prev.lineConfig,
        db: {
          ...prev.db,
          employees: employeesList,
          settings: {
            ...prev.db.settings,
            kdsEnabled: payload.hardware.kdsEnabled,
            printerEnabled: payload.hardware.printerEnabled,
            printerName: payload.hardware.printerName || prev.db.settings.printerName,
            cashDrawerEnabled: payload.hardware.cashDrawerEnabled,
          },
          auditLogs: appendAudit(
            prev.db.auditLogs,
            mgrEmp,
            'SETUP_ONBOARDING',
            sid,
            `完成首次開站設定：店長 ${mgrEmp.name}、員工 ${staffEmps.length} 位、KDS=${payload.hardware.kdsEnabled ? '開啟' : '關閉'}`
          ),
        },
      }));

      setCurrentEmployeeId(mgrEmp.id);
      try {
        window.sessionStorage.setItem(SESSION_EMP_KEY, mgrEmp.id);
      } catch {
        // ignore
      }
    },
    [commitStore]
  );

  const updateEmployeeDetails = useCallback(
    (
      employeeId: string,
      patch: Partial<Pick<Employee, 'name' | 'title' | 'lineUserId' | 'lineDisplayName' | 'pinHash' | 'patternHash' | 'active'>>
    ) => {
      commitState((prev) => ({
        ...prev,
        employees: prev.employees.map((e) =>
          e.id === employeeId ? { ...e, ...patch } : e
        ),
      }));
    },
    [commitState]
  );

  const lockSystem = useCallback(() => {
    setCurrentEmployeeId(null);
    try {
      window.sessionStorage.removeItem(SESSION_EMP_KEY);
    } catch {
      // ignore
    }
  }, []);

  const lookupMemberByPhone = useCallback((phone: string) => {
    const cleaned = phone.trim();
    if (!cleaned) return undefined;
    return dbRef.current.members.find((m) => m.phone === cleaned);
  }, []);

  const postLineApi = useCallback(
    async (
      endpoint: string,
      body: Record<string, unknown>,
      previewFallback: LineMessagePreview
    ): Promise<LineMessagePreview> => {
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            mode?: 'mock' | 'live';
            flexPayload?: Record<string, unknown>;
          };
          return {
            ...previewFallback,
            mode: data.mode ?? 'mock',
            flexPayload: data.flexPayload ?? previewFallback.flexPayload,
          };
        }
      } catch {
        // Offline / preview fallback
      }
      return previewFallback;
    },
    []
  );

  const checkoutOrder = useCallback(
    async (payload: CheckoutPayload): Promise<CheckoutResult> => {
      if (payload.appliedVoucherId) {
        const member = dbRef.current.members.find((m) => m.phone === payload.memberPhone?.trim());
        const voucher = member?.vouchers?.find((v) => v.id === payload.appliedVoucherId);
        const issue = voucher ? voucherIssue(voucher, payload.items, dbRef.current.products) : '請重新確認會員優惠券';
        if (issue) throw new Error(issue);
      }
      const actor =
        dbRef.current.employees.find((e) => e.id === currentEmployeeId) ??
        dbRef.current.employees[0];
      const settings = dbRef.current.settings;
      const now = Date.now();
      const { subtotal, discount, pointsUsed, total, pointsEarned } =
        calculateOrderTotals(
          payload.items,
          payload.discountConfig,
          payload.pointsToRedeem,
          settings.pointsEarnPerAmount,
          settings.pointsRedeemValue
        );

      let createdOrder!: Order;
      let updatedMemberPoints: number | undefined;
      const crossedLowStock: Product[] = [];

      commitState((prev) => {
        const seqStr = String(prev.orderSequence).padStart(3, '0');
        const nextProducts = prev.products.map((prod) => {
          const orderedQty = payload.items
            .filter((i) => i.productId === prod.id)
            .reduce((s, i) => s + i.quantity, 0);
          if (orderedQty === 0) return prod;
          const nextStock = Math.max(0, prod.stock - orderedQty);
          const updated = { ...prod, stock: nextStock };
          if (nextStock <= prod.safetyStock && prod.stock > prod.safetyStock) {
            crossedLowStock.push(updated);
          }
          return updated;
        });

        let nextMembers = prev.members;
        let nextPointTxs = prev.pointTransactions;
        let boundMember: Member | undefined;
        const phone = payload.memberPhone?.trim();

        const itemPointsRedeemed = payload.items.reduce(
          (sum, i) => sum + (i.redeemWithPoints || 0),
          0
        );
        const totalPointsDeducted = pointsUsed + itemPointsRedeemed;

        if (phone) {
          const existing = prev.members.find((m) => m.phone === phone);
          if (existing) {
            const newPoints = Math.max(0, existing.points - totalPointsDeducted + pointsEarned);
            const nextVouchers = payload.appliedVoucherId
              ? (existing.vouchers ?? []).map((v) =>
                  v.id === payload.appliedVoucherId ? { ...v, status: 'used' as const } : v
                )
              : existing.vouchers;
            boundMember = {
              ...existing,
              points: newPoints,
              totalSpent: existing.totalSpent + total,
              vouchers: nextVouchers,
            };
            updatedMemberPoints = newPoints;
            nextMembers = prev.members.map((m) => (m.id === existing.id ? boundMember! : m));
          } else {
            const newMember: Member = {
              id: makeId('mem'),
              phone,
              lineUserId: `U_LINE_${phone.slice(-4)}`,
              name: payload.memberName?.trim() || `會員 ${phone.slice(-4)}`,
              points: pointsEarned,
              totalSpent: total,
              createdAt: now,
            };
            boundMember = newMember;
            updatedMemberPoints = newMember.points;
            nextMembers = [newMember, ...prev.members];
          }

          const newTxs: PointTransaction[] = [];
          if (totalPointsDeducted > 0) {
            newTxs.push({
              id: makeId('ptx'),
              memberId: boundMember.id,
              delta: -totalPointsDeducted,
              balanceAfter: Math.max(0, (updatedMemberPoints ?? 0) - pointsEarned),
              reason: `門市點數折抵 / 兌換 (#${seqStr})`,
              orderNumber: seqStr,
              createdAt: now,
            });
          }
          if (pointsEarned > 0) {
            newTxs.push({
              id: makeId('ptx'),
              memberId: boundMember.id,
              delta: pointsEarned,
              balanceAfter: updatedMemberPoints ?? 0,
              reason: `門市消費集點 (#${seqStr})`,
              orderNumber: seqStr,
              createdAt: now + 1,
            });
          }
          nextPointTxs = [...newTxs, ...nextPointTxs].slice(0, 500);
        }

        const isPaid = payload.paid ?? true;
        createdOrder = {
          id: makeId('ord'),
          orderNumber: seqStr,
          type: payload.type,
          tableNo:
            payload.type === 'dine-in'
              ? payload.tableNo || '1桌'
              : `外帶 #${seqStr}`,
          source: payload.source || 'pos',
          customerName: payload.customerName,
          customerPhone: payload.customerPhone,
          items: payload.items,
          subtotal,
          discount,
          discountConfig: payload.discountConfig,
          pointsUsed,
          pointsEarned,
          appliedVoucherId: payload.appliedVoucherId,
          total,
          paymentMethod: payload.paymentMethod,
          cashReceived: isPaid ? payload.cashReceived : undefined,
          changeGiven:
            isPaid &&
            payload.paymentMethod === 'cash' &&
            typeof payload.cashReceived === 'number'
              ? Math.max(0, payload.cashReceived - total)
              : undefined,
          status: 'pending',
          paid: isPaid,
          paidAt: isPaid ? now : undefined,
          staffId: actor.id,
          staffName: actor.name,
          memberId: boundMember?.id,
          memberPhone: boundMember?.phone,
          memberName: boundMember?.name,
          createdAt: now,
          updatedAt: now,
        };

        return {
          ...prev,
          products: nextProducts,
          members: nextMembers,
          pointTransactions: nextPointTxs,
          orders: [createdOrder, ...prev.orders],
          orderSequence: prev.orderSequence + 1,
        };
      });

      const storeLineConfig = platformRef.current.stores[activeStoreIdRef.current]?.lineConfig;
      const receiptFlex = buildReceiptFlexMessage(createdOrder, updatedMemberPoints);
      const receiptPreview = await postLineApi(
        '/api/line/send-receipt',
        {
          order: createdOrder,
          memberPointsTotal: updatedMemberPoints,
          lineUserId: createdOrder.memberPhone
            ? dbRef.current.members.find((m) => m.phone === createdOrder.memberPhone)?.lineUserId
            : undefined,
          lineConfig: storeLineConfig,
          flexPayload: receiptFlex,
        },
        {
          id: makeId('line'),
          kind: 'receipt',
          recipient: createdOrder.memberName
            ? `${createdOrder.memberName} (${createdOrder.memberPhone})`
            : '現場顧客（未綁定手機）',
          mode: 'mock',
          sentAt: Date.now(),
          flexPayload: receiptFlex,
          summary: `電子收據 #${createdOrder.orderNumber} · NT$${createdOrder.total}`,
        }
      );

      const extraPreviews: LineMessagePreview[] = [receiptPreview];

      if (crossedLowStock.length > 0) {
        const lowFlex = buildLowStockFlexMessage(crossedLowStock);
        const lowPreview = await postLineApi(
          '/api/line/notify-manager',
          {
            kind: 'low_stock',
            products: crossedLowStock,
            lineConfig: storeLineConfig,
            flexPayload: lowFlex,
          },
          {
            id: makeId('line'),
            kind: 'low_stock',
            recipient: '門市店長 LINE',
            mode: 'mock',
            sentAt: Date.now(),
            flexPayload: lowFlex,
            summary: `低庫存警告：${crossedLowStock.map((p) => `${p.name}(剩${p.stock})`).join('、')}`,
          }
        );
        extraPreviews.unshift(lowPreview);
      }

      commitState((prev) => ({
        ...prev,
        linePreviews: [...extraPreviews, ...prev.linePreviews].slice(0, 30),
        auditLogs:
          crossedLowStock.length > 0
            ? appendAudit(
                prev.auditLogs,
                actor,
                'LINE_LOW_STOCK',
                crossedLowStock.map((p) => p.id).join(','),
                `自動發送低庫存警報：${crossedLowStock.map((p) => p.name).join('、')}`
              )
            : prev.auditLogs,
      }));

      return {
        order: createdOrder,
        linePreview: receiptPreview,
        lowStockTriggered: crossedLowStock,
      };
    },
    [commitState, currentEmployeeId, postLineApi]
  );

  const submitLiffOrder = useCallback(
    async (payload: {
      tableNo: string;
      type: OrderType;
      items: OrderItem[];
      memberPhone?: string;
      memberName?: string;
      lineUserId?: string;
      pickupAt?: number;
      needsUtensils?: boolean;
      takeoutAnswers?: { question: string; answer: string }[];
      voucherId?: string;
    }): Promise<Order> => {
      const now = Date.now();
      if (!hasTodayShift(dbRef.current.shifts, now)) throw new Error('門市尚未完成今日開班，請稍後再點餐。');
      const settings = dbRef.current.settings;
      const member = dbRef.current.members.find((m) => m.phone === payload.memberPhone?.trim());
      const voucher = payload.voucherId ? member?.vouchers?.find((v) => v.id === payload.voucherId) : undefined;
      if (payload.voucherId && !voucher) throw new Error('找不到此會員的優惠券');
      const prepared = voucher ? applyVoucher(voucher, payload.items, dbRef.current.products) : { items: payload.items, discount: { type: 'none' as const, value: 0 } };
      const orderItems = prepared.items;
      const { subtotal, discount, total, pointsEarned } = calculateOrderTotals(
        orderItems,
        prepared.discount,
        0,
        settings.pointsEarnPerAmount,
        settings.pointsRedeemValue
      );
      let createdOrder!: Order;
      let resolvedLineUserId = payload.lineUserId;

      commitState((prev) => {
        const seqStr = String(prev.orderSequence).padStart(3, '0');
        const nextProducts = prev.products.map((prod) => {
          const orderedQty = orderItems
            .filter((i) => i.productId === prod.id)
            .reduce((s, i) => s + i.quantity, 0);
          return orderedQty > 0
            ? { ...prod, stock: Math.max(0, prod.stock - orderedQty) }
            : prod;
        });

        let nextMembers = prev.members;
        let nextPointTxs = prev.pointTransactions;
        let boundMember: Member | undefined;
        const phone = payload.memberPhone?.trim();

        if (phone || payload.lineUserId) {
          const itemPointsRedeemed = orderItems.reduce(
            (sum, i) => sum + (i.redeemWithPoints || 0),
            0
          );
          const existing = prev.members.find(
            (m) =>
              (phone && m.phone === phone) ||
              (payload.lineUserId && m.lineUserId === payload.lineUserId)
          );
          if (existing) {
            const nextPoints = Math.max(0, existing.points - itemPointsRedeemed + pointsEarned);
            boundMember = {
              ...existing,
              vouchers: payload.voucherId ? (existing.vouchers ?? []).map((v) => v.id === payload.voucherId ? { ...v, status: 'used' as const } : v) : existing.vouchers,
              lineUserId: payload.lineUserId || existing.lineUserId,
              points: nextPoints,
              totalSpent: existing.totalSpent + total,
            };
            nextMembers = prev.members.map((m) => (m.id === existing.id ? boundMember! : m));
          } else if (phone) {
            boundMember = {
              id: makeId('mem'),
              phone,
              lineUserId: payload.lineUserId,
              name: payload.memberName?.trim() || `LINE 會員`,
              points: pointsEarned,
              totalSpent: total,
              createdAt: now,
            };
            nextMembers = [boundMember, ...prev.members];
          }
          if (boundMember?.lineUserId) {
            resolvedLineUserId = boundMember.lineUserId;
          }

          if (boundMember) {
            const newTxs: PointTransaction[] = [];
            if (itemPointsRedeemed > 0) {
              newTxs.push({
                id: makeId('ptx'),
                memberId: boundMember.id,
                delta: -itemPointsRedeemed,
                balanceAfter: Math.max(0, boundMember.points - pointsEarned),
                reason: `LINE 點數兌換商品 (#${seqStr})`,
                orderNumber: seqStr,
                createdAt: now,
              });
            }
            if (pointsEarned > 0) {
              newTxs.push({
                id: makeId('ptx'),
                memberId: boundMember.id,
                delta: pointsEarned,
                balanceAfter: boundMember.points,
                reason: `${payload.type === 'dine-in' ? '內用掃碼點餐集點' : '外帶點餐集點'} (#${seqStr})`,
                orderNumber: seqStr,
                createdAt: now + 1,
              });
            }
            if (newTxs.length > 0) {
              nextPointTxs = [...newTxs, ...nextPointTxs].slice(0, 500);
            }
          }
        }

        createdOrder = {
          id: makeId('ord-liff'),
          orderNumber: seqStr,
          type: payload.type,
          tableNo: payload.type === 'dine-in' ? payload.tableNo : `外帶 #${seqStr}`,
          source: 'liff',
          pickupAt: payload.pickupAt,
          needsUtensils: payload.needsUtensils,
          takeoutAnswers: payload.takeoutAnswers,
          items: orderItems,
          subtotal,
          discount,
          discountConfig: prepared.discount,
          appliedVoucherId: payload.voucherId,
          pointsUsed: orderItems.reduce((sum, i) => sum + (i.redeemWithPoints || 0), 0),
          pointsEarned,
          total,
          paymentMethod: 'cash',
          status: 'pending',
          paid: false,
          staffId: 'liff-online',
          staffName: payload.type === 'dine-in' ? 'LINE 桌號掃碼' : 'LINE 外帶點餐',
          memberId: boundMember?.id,
          memberPhone: boundMember?.phone || phone,
          memberName: boundMember?.name || payload.memberName || 'LINE 顧客',
          createdAt: now,
          updatedAt: now,
        };

        return {
          ...prev,
          products: nextProducts,
          members: nextMembers,
          pointTransactions: nextPointTxs,
          orders: [createdOrder, ...prev.orders],
          orderSequence: prev.orderSequence + 1,
        };
      });

      const storeLineConfig = platformRef.current.stores[activeStoreIdRef.current]?.lineConfig;
      try {
        await fetch('/api/liff/order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            storeName: settings.storeName,
            orderNumber: createdOrder.orderNumber,
            type: createdOrder.type,
            tableNo: createdOrder.tableNo,
            items: createdOrder.items,
            total: createdOrder.total,
            checkoutTiming: settings.checkoutTiming,
            memberPhone: createdOrder.memberPhone,
            memberName: createdOrder.memberName,
            lineUserId: resolvedLineUserId,
            lineConfig: storeLineConfig,
          }),
        });
      } catch {
        // continue gracefully
      }

      return createdOrder;
    },
    [commitState]
  );

  const redeemProductWithPoints = useCallback(
    async ({ product, memberId }: { product: Product; memberId: string }): Promise<Order> => {
      const cost = product.redeemPoints || 0;
      if (cost <= 0) throw new Error('此商品未開放點數兌換');
      const now = Date.now();
      let createdOrder!: Order;

      commitState((prev) => {
        const member = prev.members.find((m) => m.id === memberId);
        if (!member) throw new Error('找不到會員資料');
        if (member.points < cost) throw new Error('會員點數不足');

        const seqStr = String(prev.orderSequence).padStart(3, '0');
        const nextBalance = member.points - cost;

        const nextMembers = prev.members.map((m) =>
          m.id === memberId ? { ...m, points: nextBalance } : m
        );
        const nextProducts = prev.products.map((p) =>
          p.id === product.id ? { ...p, stock: Math.max(0, p.stock - 1) } : p
        );

        const redeemItem: OrderItem = {
          id: makeId('item'),
          productId: product.id,
          productName: `${product.name} (點數兌換)`,
          unitPrice: 0,
          quantity: 1,
          selectedModifiers: [],
          note: `扣除 ${cost} 點兌換`,
          redeemWithPoints: cost,
          lineTotal: 0,
        };

        createdOrder = {
          id: makeId('ord-redeem'),
          orderNumber: seqStr,
          type: 'takeout',
          tableNo: `兌換 #${seqStr}`,
          source: 'liff',
          items: [redeemItem],
          subtotal: 0,
          discount: 0,
          pointsUsed: cost,
          pointsEarned: 0,
          total: 0,
          paymentMethod: 'line_pay',
          status: 'pending',
          paid: true,
          staffId: 'liff-redeem',
          staffName: '會員點數兌換',
          memberId: member.id,
          memberPhone: member.phone,
          memberName: member.name,
          createdAt: now,
          updatedAt: now,
        };

        const tx: PointTransaction = {
          id: makeId('ptx'),
          memberId: member.id,
          delta: -cost,
          balanceAfter: nextBalance,
          reason: `點數兌換商品：${product.name} (#${seqStr})`,
          orderNumber: seqStr,
          createdAt: now,
        };

        return {
          ...prev,
          products: nextProducts,
          members: nextMembers,
          pointTransactions: [tx, ...prev.pointTransactions].slice(0, 500),
          orders: [createdOrder, ...prev.orders],
          orderSequence: prev.orderSequence + 1,
        };
      });

      return createdOrder;
    },
    [commitState]
  );

  const holdOrder = useCallback(
    (payload: {
      label: string;
      type: OrderType;
      tableNo: string;
      items: OrderItem[];
      discountConfig: DiscountConfig;
      memberPhone?: string;
    }) => {
      const actor =
        dbRef.current.employees.find((e) => e.id === currentEmployeeId) ??
        dbRef.current.employees[0];
      const held: HeldOrder = {
        id: makeId('hold'),
        label: payload.label.trim() || (payload.type === 'dine-in' ? payload.tableNo : '外帶暫存'),
        type: payload.type,
        tableNo: payload.tableNo,
        items: payload.items,
        discountConfig: payload.discountConfig,
        memberPhone: payload.memberPhone,
        staffId: actor.id,
        staffName: actor.name,
        heldAt: Date.now(),
      };
      commitState((prev) => ({
        ...prev,
        heldOrders: [held, ...prev.heldOrders],
      }));
      return held;
    },
    [commitState, currentEmployeeId]
  );

  const deleteHeldOrder = useCallback(
    (heldId: string) => {
      commitState((prev) => ({
        ...prev,
        heldOrders: prev.heldOrders.filter((h) => h.id !== heldId),
      }));
    },
    [commitState]
  );

  const updateOrderStatus = useCallback(
    (orderId: string, status: OrderStatus) => {
      commitState((prev) => ({
        ...prev,
        orders: prev.orders.map((ord) =>
          ord.id === orderId ? { ...ord, status, updatedAt: Date.now() } : ord
        ),
      }));
    },
    [commitState]
  );

  const markOrderPaid = useCallback(
    (orderId: string, paymentMethod: PaymentMethod, cashReceived?: number, membership?: { phone: string; name?: string; voucherId?: string }) => {
      commitState((prev) => {
        const order = prev.orders.find((o) => o.id === orderId);
        if (!order || order.paid === true) return prev;
        let members = prev.members;
        let transactions = prev.pointTransactions;
        let member = order.memberId ? members.find((m) => m.id === order.memberId) : undefined;
        if (!member && membership?.phone) member = members.find((m) => m.phone === membership.phone.trim());
        let earned = order.pointsEarned;
        const phone = membership?.phone.trim();
        if (!order.memberId && phone) {
          earned = Math.floor(order.total / Math.max(1, prev.settings.pointsEarnPerAmount));
          const existing = members.find((m) => m.phone === phone);
          member = existing ? { ...existing, points: existing.points + earned, totalSpent: existing.totalSpent + order.total } : {
            id: makeId('mem'), phone, name: membership?.name?.trim() || `會員 ${phone.slice(-4)}`,
            points: earned, totalSpent: order.total, createdAt: Date.now(),
            vouchers: (prev.settings.voucherTemplates ?? []).filter((t) => t.active && t.autoGrantOnRegister).map((t) => buildVoucherFromTemplate(t)),
          };
          members = existing ? members.map((m) => m.id === existing.id ? member! : m) : [member, ...members];
          if (earned > 0) transactions = [{ id: makeId('ptx'), memberId: member.id, delta: earned,
            balanceAfter: member.points, reason: `門市結帳集點 (#${order.orderNumber})`, orderNumber: order.orderNumber, createdAt: Date.now() }, ...transactions];
        }
        if (member && membership?.voucherId) {
          const voucherId = membership.voucherId;
          members = members.map((m) => m.id === member!.id ? { ...m, vouchers: (m.vouchers ?? []).map((v) => v.id === voucherId ? { ...v, status: 'used' as const } : v) } : m);
        }
        return {
        ...prev, members, pointTransactions: transactions,
        orders: prev.orders.map((ord) =>
          ord.id === orderId
            ? {
                ...ord,
                memberId: member?.id || ord.memberId,
                memberName: member?.name || ord.memberName,
                memberPhone: member?.phone || ord.memberPhone,
                pointsEarned: earned,
                appliedVoucherId: membership?.voucherId ?? ord.appliedVoucherId,
                paid: true,
                paidAt: Date.now(),
                paymentMethod,
                cashReceived,
                changeGiven:
                  paymentMethod === 'cash' && typeof cashReceived === 'number'
                    ? Math.max(0, cashReceived - ord.total)
                    : undefined,
                updatedAt: Date.now(),
              }
            : ord
        ),
      }; });
    },
    [commitState]
  );

  const voidOrder = useCallback(
    (orderId: string, reason: string, manager: Employee) => {
      commitState((prev) => {
        const target = prev.orders.find((o) => o.id === orderId);
        if (!target || target.status === 'voided') return prev;

        const qtyMap = new Map<string, number>();
        for (const item of target.items) {
          qtyMap.set(item.productId, (qtyMap.get(item.productId) ?? 0) + item.quantity);
        }

        const nextProducts = prev.products.map((p) => {
          const restore = qtyMap.get(p.id) ?? 0;
          return restore > 0 ? { ...p, stock: p.stock + restore } : p;
        });

        const nextOrders = prev.orders.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status: 'voided' as const,
                voidReason: reason,
                voidedBy: manager.name,
                voidedAt: Date.now(),
                updatedAt: Date.now(),
              }
            : o
        );

        return {
          ...prev,
          products: nextProducts,
          orders: nextOrders,
          members: target.appliedVoucherId ? prev.members.map((m) => m.id === target.memberId ? { ...m, vouchers: (m.vouchers ?? []).map((v) => v.id === target.appliedVoucherId ? { ...v, status: v.expiresAt > Date.now() ? 'available' as const : 'expired' as const } : v) } : m) : prev.members,
          auditLogs: appendAudit(
            prev.auditLogs,
            manager,
            'VOID_ORDER',
            target.orderNumber,
            `作廢單號 #${target.orderNumber} (NT$${target.total})，原因：${reason}，已回補庫存`
          ),
        };
      });
    },
    [commitState]
  );

  const updateProduct = useCallback(
    (
      productId: string,
      patch: Partial<
        Pick<
          Product,
          | 'name'
          | 'categoryId'
          | 'description'
          | 'price'
          | 'redeemPoints'
          | 'stock'
          | 'safetyStock'
          | 'available'
          | 'modifierGroupIds'
          | 'modifiers'
        >
      >,
      manager: Employee,
      auditAction: AuditAction = 'UPDATE_PRODUCT'
    ) => {
      commitState((prev) => {
        const target = prev.products.find((p) => p.id === productId);
        if (!target) return prev;
        const nextProducts = prev.products.map((p) => {
          if (p.id !== productId) return p;
          const merged = { ...p, ...patch };
          if (patch.modifierGroupIds) {
            const tplMap = new Map(prev.modifierTemplates.map((g) => [g.id, g]));
            merged.modifiers = patch.modifierGroupIds
              .map((id) => tplMap.get(id))
              .filter((g): g is ModifierGroup => Boolean(g));
          }
          return merged;
        });
        return {
          ...prev,
          products: nextProducts,
          auditLogs: appendAudit(
            prev.auditLogs,
            manager,
            auditAction,
            productId,
            `更新商品「${patch.name || target.name}」`
          ),
        };
      });
    },
    [commitState]
  );

  const createProduct = useCallback(
    (
      input: {
        name: string;
        categoryId: string;
        description?: string;
        price: number;
        redeemPoints?: number;
        stock: number;
        safetyStock: number;
        modifierGroupIds: string[];
        available: boolean;
      },
      manager: Employee
    ): Product => {
      const tplMap = new Map(dbRef.current.modifierTemplates.map((g) => [g.id, g]));
      const resolvedMods = input.modifierGroupIds
        .map((id) => tplMap.get(id))
        .filter((g): g is ModifierGroup => Boolean(g));

      const created: Product = {
        id: makeId('prd'),
        name: input.name.trim(),
        categoryId: input.categoryId,
        description: input.description?.trim() || undefined,
        price: Math.max(0, input.price),
        redeemPoints: input.redeemPoints && input.redeemPoints > 0 ? input.redeemPoints : undefined,
        stock: Math.max(0, input.stock),
        safetyStock: Math.max(0, input.safetyStock),
        modifierGroupIds: input.modifierGroupIds,
        modifiers: resolvedMods,
        available: input.available,
      };
      commitState((prev) => ({
        ...prev,
        products: [...prev.products, created],
        auditLogs: appendAudit(
          prev.auditLogs,
          manager,
          'CREATE_PRODUCT',
          created.id,
          `新增菜單品項「${created.name}」 NT$${created.price}`
        ),
      }));
      return created;
    },
    [commitState]
  );

  const deleteProduct = useCallback(
    (productId: string, manager: Employee) => {
      commitState((prev) => {
        const target = prev.products.find((p) => p.id === productId);
        return {
          ...prev,
          products: prev.products.filter((p) => p.id !== productId),
          auditLogs: appendAudit(
            prev.auditLogs,
            manager,
            'DELETE_PRODUCT',
            productId,
            `刪除菜單品項「${target?.name || productId}」`
          ),
        };
      });
    },
    [commitState]
  );

  const upsertCategory = useCallback(
    (input: { id?: string; name: string; sortOrder: number }, manager: Employee) => {
      commitState((prev) => {
        const exists = input.id && prev.categories.some((c) => c.id === input.id);
        const nextCats: Category[] = exists
          ? prev.categories.map((c) =>
              c.id === input.id ? { ...c, name: input.name.trim(), sortOrder: input.sortOrder } : c
            )
          : [
              ...prev.categories,
              { id: makeId('cat'), name: input.name.trim(), sortOrder: input.sortOrder },
            ];
        return {
          ...prev,
          categories: nextCats,
          auditLogs: appendAudit(
            prev.auditLogs,
            manager,
            'UPDATE_CATEGORY',
            input.id || 'new',
            `${exists ? '更新' : '新增'}分類「${input.name.trim()}」`
          ),
        };
      });
    },
    [commitState]
  );

  const deleteCategory = useCallback(
    (categoryId: string, manager: Employee) => {
      commitState((prev) => ({
        ...prev,
        categories: prev.categories.filter((c) => c.id !== categoryId),
        auditLogs: appendAudit(
          prev.auditLogs,
          manager,
          'UPDATE_CATEGORY',
          categoryId,
          `刪除分類 ${categoryId}`
        ),
      }));
    },
    [commitState]
  );

  const upsertModifierGroup = useCallback(
    (group: ModifierGroup, manager: Employee) => {
      commitState((prev) => {
        const exists = prev.modifierTemplates.some((g) => g.id === group.id);
        const nextTemplates = exists
          ? prev.modifierTemplates.map((g) => (g.id === group.id ? group : g))
          : [...prev.modifierTemplates, { ...group, id: group.id || makeId('mod') }];
        const tplMap = new Map(nextTemplates.map((g) => [g.id, g]));
        const nextProducts = prev.products.map((p) =>
          p.modifierGroupIds?.includes(group.id)
            ? {
                ...p,
                modifiers: p.modifierGroupIds
                  .map((id) => tplMap.get(id))
                  .filter((g): g is ModifierGroup => Boolean(g)),
              }
            : p
        );
        return {
          ...prev,
          modifierTemplates: nextTemplates,
          products: nextProducts,
          auditLogs: appendAudit(
            prev.auditLogs,
            manager,
            'UPDATE_MODIFIER',
            group.id,
            `${exists ? '更新' : '新增'}附加選項群組「${group.name}」`
          ),
        };
      });
    },
    [commitState]
  );

  const deleteModifierGroup = useCallback(
    (groupId: string, manager: Employee) => {
      commitState((prev) => ({
        ...prev,
        modifierTemplates: prev.modifierTemplates.filter((g) => g.id !== groupId),
        products: prev.products.map((p) => ({
          ...p,
          modifierGroupIds: p.modifierGroupIds?.filter((id) => id !== groupId),
          modifiers: p.modifiers.filter((g) => g.id !== groupId),
        })),
        auditLogs: appendAudit(
          prev.auditLogs,
          manager,
          'UPDATE_MODIFIER',
          groupId,
          `刪除附加選項群組 ${groupId}`
        ),
      }));
    },
    [commitState]
  );

  const upsertTable = useCallback(
    (table: DiningTable, manager: Employee) => {
      commitState((prev) => {
        const exists = prev.tables.some((t) => t.id === table.id);
        const nextTables = exists
          ? prev.tables.map((t) => (t.id === table.id ? table : t))
          : [...prev.tables, { ...table, id: table.id || makeId('tbl') }];
        return {
          ...prev,
          tables: nextTables,
          auditLogs: appendAudit(
            prev.auditLogs,
            manager,
            'UPDATE_SETTINGS',
            table.id,
            `${exists ? '更新' : '新增'}桌位「${table.name}」`
          ),
        };
      });
    },
    [commitState]
  );

  const deleteTable = useCallback(
    (tableId: string, manager: Employee) => {
      commitState((prev) => ({
        ...prev,
        tables: prev.tables.filter((t) => t.id !== tableId),
        auditLogs: appendAudit(
          prev.auditLogs,
          manager,
          'UPDATE_SETTINGS',
          tableId,
          `移除桌位 ${tableId}`
        ),
      }));
    },
    [commitState]
  );

  const updateSettings = useCallback(
    (patch: Partial<StoreSettings>, manager: Employee) => {
      commitState((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
        auditLogs: appendAudit(
          prev.auditLogs,
          manager,
          'UPDATE_SETTINGS',
          'store_settings',
          `更新門市設定（${Object.keys(patch).join(', ')}）`
        ),
      }));
    },
    [commitState]
  );

  const buildVoucherFromTemplate = (tpl: VoucherTemplate): GiftVoucher => {
    const now = Date.now();
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    const prefix = tpl.codePrefix.trim().toUpperCase() || 'CPN';
    return {
      id: makeId('vch'),
      templateId: tpl.id,
      title: tpl.title,
      subtitle: tpl.subtitle,
      code: `${prefix}-${rand}`,
      conditionType: tpl.conditionType,
      minSpend: tpl.conditionType === 'conditional' ? Math.max(0, tpl.minSpend) : 0,
      conditionNote: tpl.conditionNote,
      rewardType: tpl.rewardType,
      freeProductId: tpl.freeProductId,
      rewardValue: tpl.rewardValue,
      status: 'available',
      expiresAt: now + Math.max(1, tpl.validDays) * 86400000,
      createdAt: now,
    };
  };

  const upsertVoucherTemplate = useCallback(
    (
      input: Omit<VoucherTemplate, 'id' | 'createdAt'> & { id?: string },
      manager: Employee
    ): VoucherTemplate => {
      let saved!: VoucherTemplate;
      commitState((prev) => {
        const list = prev.settings.voucherTemplates ?? [];
        const existing = input.id ? list.find((t) => t.id === input.id) : undefined;
        saved = {
          ...input,
          id: existing?.id || makeId('vtpl'),
          title: input.title.trim(),
          subtitle: input.subtitle.trim(),
          codePrefix: (input.codePrefix || 'CPN').trim().toUpperCase().slice(0, 8),
          minSpend: input.conditionType === 'conditional' ? Math.max(0, Number(input.minSpend) || 0) : 0,
          rewardValue: Math.max(0, Number(input.rewardValue) || 0),
          validDays: Math.max(1, Number(input.validDays) || 30),
          createdAt: existing?.createdAt ?? Date.now(),
        };
        const nextTemplates = existing
          ? list.map((t) => (t.id === existing.id ? saved : t))
          : [saved, ...list];
        return {
          ...prev,
          settings: {
            ...prev.settings,
            voucherTemplates: nextTemplates,
          },
          auditLogs: appendAudit(
            prev.auditLogs,
            manager,
            'UPDATE_SETTINGS',
            saved.id,
            `${existing ? '更新' : '新增'}${saved.conditionType === 'conditional' ? '條件式' : '非條件式'}優惠券「${saved.title}」`
          ),
        };
      });
      return saved;
    },
    [commitState]
  );

  const deleteVoucherTemplate = useCallback(
    (templateId: string, manager: Employee) => {
      commitState((prev) => {
        const list = prev.settings.voucherTemplates ?? [];
        const target = list.find((t) => t.id === templateId);
        return {
          ...prev,
          settings: {
            ...prev.settings,
            voucherTemplates: list.filter((t) => t.id !== templateId),
          },
          auditLogs: appendAudit(
            prev.auditLogs,
            manager,
            'UPDATE_SETTINGS',
            templateId,
            `刪除優惠券範本「${target?.title || templateId}」`
          ),
        };
      });
    },
    [commitState]
  );

  const issueVoucherToMembers = useCallback(
    (templateId: string, memberIds: string[] | 'all', manager: Employee): number => {
      let issuedCount = 0;
      commitState((prev) => {
        const tpl = (prev.settings.voucherTemplates ?? []).find((t) => t.id === templateId);
        if (!tpl) return prev;
        const targetSet = memberIds === 'all' ? null : new Set(memberIds);
        const nextMembers = prev.members.map((m) => {
          if (targetSet && !targetSet.has(m.id)) return m;
          issuedCount += 1;
          const voucher = buildVoucherFromTemplate(tpl);
          return {
            ...m,
            vouchers: [voucher, ...(m.vouchers ?? [])],
          };
        });
        return {
          ...prev,
          members: nextMembers,
          auditLogs: appendAudit(
            prev.auditLogs,
            manager,
            'UPDATE_MEMBER_POINTS',
            tpl.id,
            `發放優惠券「${tpl.title}」給 ${issuedCount} 位會員`
          ),
        };
      });
      return issuedCount;
    },
    [commitState]
  );

  const revokeMemberVoucher = useCallback(
    (memberId: string, voucherId: string, manager: Employee) => {
      commitState((prev) => ({
        ...prev,
        members: prev.members.map((m) =>
          m.id === memberId
            ? { ...m, vouchers: (m.vouchers ?? []).filter((v) => v.id !== voucherId) }
            : m
        ),
        auditLogs: appendAudit(
          prev.auditLogs,
          manager,
          'UPDATE_MEMBER_POINTS',
          voucherId,
          `回收會員優惠券 (${voucherId})`
        ),
      }));
    },
    [commitState]
  );

  const upsertMember = useCallback(
    (
      input: { id?: string; phone: string; name: string; lineUserId?: string },
      manager?: Employee
    ): Member => {
      let saved!: Member;
      commitState((prev) => {
        const existing = prev.members.find(
          (m) => (input.id && m.id === input.id) || m.phone === input.phone.trim()
        );
        if (existing) {
          saved = {
            ...existing,
            phone: input.phone.trim(),
            name: input.name.trim() || existing.name,
            lineUserId: input.lineUserId ?? existing.lineUserId,
          };
          return {
            ...prev,
            members: prev.members.map((m) => (m.id === existing.id ? saved : m)),
          };
        }
        const autoVouchers = (prev.settings.voucherTemplates ?? [])
          .filter((t) => t.active && t.autoGrantOnRegister)
          .map((t) => buildVoucherFromTemplate(t));
        saved = {
          id: makeId('mem'),
          phone: input.phone.trim(),
          name: input.name.trim() || `會員 ${input.phone.slice(-4)}`,
          lineUserId: input.lineUserId,
          points: 0,
          totalSpent: 0,
          vouchers: autoVouchers,
          createdAt: Date.now(),
        };
        return {
          ...prev,
          members: [saved, ...prev.members],
          auditLogs: manager
            ? appendAudit(
                prev.auditLogs,
                manager,
                'UPDATE_MEMBER_POINTS',
                saved.id,
                `建立會員「${saved.name}」(${saved.phone})`
              )
            : prev.auditLogs,
        };
      });
      return saved;
    },
    [commitState]
  );

  const adjustMemberPoints = useCallback(
    (memberId: string, delta: number, reason: string, manager: Employee) => {
      commitState((prev) => {
        const target = prev.members.find((m) => m.id === memberId);
        if (!target) return prev;
        const nextBalance = Math.max(0, target.points + delta);
        const actualDelta = nextBalance - target.points;
        const tx: PointTransaction = {
          id: makeId('ptx'),
          memberId,
          delta: actualDelta,
          balanceAfter: nextBalance,
          reason: reason.trim() || '店長手動調整點數',
          createdAt: Date.now(),
        };
        return {
          ...prev,
          members: prev.members.map((m) =>
            m.id === memberId ? { ...m, points: nextBalance } : m
          ),
          pointTransactions: [tx, ...prev.pointTransactions].slice(0, 500),
          auditLogs: appendAudit(
            prev.auditLogs,
            manager,
            'UPDATE_MEMBER_POINTS',
            memberId,
            `調整會員「${target.name}」點數 ${actualDelta >= 0 ? `+${actualDelta}` : actualDelta}（原因：${tx.reason}）`
          ),
        };
      });
    },
    [commitState]
  );

  const updateEmployeePattern = useCallback(
    (employeeId: string, newPattern: string, manager: Employee) => {
      const nextHash = hashPattern(newPattern);
      commitState((prev) => {
        const target = prev.employees.find((e) => e.id === employeeId);
        if (!target) return prev;
        return {
          ...prev,
          employees: prev.employees.map((e) =>
            e.id === employeeId ? { ...e, patternHash: nextHash } : e
          ),
          auditLogs: appendAudit(
            prev.auditLogs,
            manager,
            'UPDATE_PATTERN',
            employeeId,
            `更新員工「${target.name}」九宮格登入圖形鎖`
          ),
        };
      });
    },
    [commitState]
  );

  const createEmployee = useCallback(
    (
      input: {
        name: string;
        title: string;
        role: EmployeeRole;
        pattern: string;
        pin?: string;
        lineUserId?: string;
        lineBindCode?: string;
      },
      manager: Employee
    ) => {
      const newEmp: Employee = {
        id: makeId('emp'),
        name: input.name.trim(),
        title: input.title.trim() || (input.role === 'manager' ? '值班店長' : '門市夥伴'),
        role: input.role,
        patternHash: hashPattern(input.pattern),
        pinHash: input.pin ? hashPattern(input.pin) : undefined,
        lineUserId: input.lineUserId,
        lineBindCode: input.lineBindCode || `EMP-${Date.now().toString(36).slice(-4).toUpperCase()}`,
        active: true,
      };
      commitState((prev) => ({
        ...prev,
        employees: [...prev.employees, newEmp],
        auditLogs: appendAudit(
          prev.auditLogs,
          manager,
          'CREATE_EMPLOYEE',
          newEmp.id,
          `新增${newEmp.role === 'manager' ? '店長' : '店員'}帳號：${newEmp.name}`
        ),
      }));
    },
    [commitState]
  );

  const triggerDailyReportLine = useCallback(
    async (manager: Employee): Promise<LineMessagePreview> => {
      const current = dbRef.current;
      const validOrders = current.orders.filter((o) => o.status !== 'voided');
      const voidOrders = current.orders.filter((o) => o.status === 'voided');
      const totalRevenue = validOrders.reduce((s, o) => s + o.total, 0);
      const orderCount = validOrders.length;
      const avgOrderValue = orderCount > 0 ? Math.round(totalRevenue / orderCount) : 0;
      const voidAmount = voidOrders.reduce((s, o) => s + o.total, 0);

      const productMap = new Map<string, { name: string; qty: number; revenue: number }>();
      for (const ord of validOrders) {
        for (const item of ord.items) {
          const prevEntry = productMap.get(item.productId) ?? {
            name: item.productName,
            qty: 0,
            revenue: 0,
          };
          prevEntry.qty += item.quantity;
          prevEntry.revenue += item.lineTotal;
          productMap.set(item.productId, prevEntry);
        }
      }
      const topProducts = Array.from(productMap.values()).sort((a, b) => b.qty - a.qty);
      const dateLabel = new Date().toLocaleDateString('zh-TW', {
        month: '2-digit',
        day: '2-digit',
      });

      const flexPayload = buildDailyReportFlexMessage({
        dateLabel,
        totalRevenue,
        orderCount,
        avgOrderValue,
        voidCount: voidOrders.length,
        voidAmount,
        topProducts,
      });

      const staffMap = new Map<string, { orderCount: number; revenue: number }>();
      for (const ord of validOrders) {
        const prevStaff = staffMap.get(ord.staffId) ?? { orderCount: 0, revenue: 0 };
        prevStaff.orderCount += 1;
        prevStaff.revenue += ord.total;
        staffMap.set(ord.staffId, prevStaff);
      }
      const staffSummaries = current.employees
        .filter((e) => e.active && e.lineUserId)
        .map((e) => ({
          staffId: e.id,
          staffName: e.name,
          lineUserId: e.lineUserId,
          orderCount: staffMap.get(e.id)?.orderCount ?? 0,
          revenue: staffMap.get(e.id)?.revenue ?? 0,
        }));

      const storeLineConfig = platformRef.current.stores[activeStoreIdRef.current]?.lineConfig;
      const preview = await postLineApi(
        '/api/line/daily-report',
        {
          storeName: current.settings.storeName,
          report: {
            dateLabel,
            totalRevenue,
            orderCount,
            avgOrderValue,
            voidCount: voidOrders.length,
            voidAmount,
            topProducts,
          },
          staffSummaries,
          lineConfig: storeLineConfig,
          flexPayload,
        },
        {
          id: makeId('line'),
          kind: 'daily_report',
          recipient: '門市店長與綁定人員 LINE',
          mode: 'mock',
          sentAt: Date.now(),
          flexPayload,
          summary: `打烊日報表 (${dateLabel}) · 營收 NT$${totalRevenue.toLocaleString()}`,
        }
      );

      commitState((prev) => ({
        ...prev,
        linePreviews: [preview, ...prev.linePreviews].slice(0, 30),
        auditLogs: appendAudit(
          prev.auditLogs,
          manager,
          'LINE_DAILY_REPORT',
          'daily_report',
          `推播打烊日報表與個人業績至 LINE (營收 NT$${totalRevenue} / ${orderCount} 單)`
        ),
      }));

      return preview;
    },
    [commitState, postLineApi]
  );

  const triggerLowStockLine = useCallback(
    async (manager?: Employee): Promise<LineMessagePreview | null> => {
      const low = dbRef.current.products.filter(
        (p) => p.available && p.stock <= p.safetyStock
      );
      if (low.length === 0) return null;
      const flexPayload = buildLowStockFlexMessage(low);
      const storeLineConfig = platformRef.current.stores[activeStoreIdRef.current]?.lineConfig;
      const preview = await postLineApi(
        '/api/line/notify-manager',
        {
          kind: 'low_stock',
          products: low,
          lineConfig: storeLineConfig,
          flexPayload,
        },
        {
          id: makeId('line'),
          kind: 'low_stock',
          recipient: '門市店長 LINE',
          mode: 'mock',
          sentAt: Date.now(),
          flexPayload,
          summary: `手動發送低庫存警報 (${low.length} 項商品)`,
        }
      );
      const actor = manager ?? dbRef.current.employees[1] ?? dbRef.current.employees[0];
      commitState((prev) => ({
        ...prev,
        linePreviews: [preview, ...prev.linePreviews].slice(0, 30),
        auditLogs: appendAudit(
          prev.auditLogs,
          actor,
          'LINE_LOW_STOCK',
          'manual_low_stock',
          `手動發送低庫存警報至店長 LINE (${low.length} 項)`
        ),
      }));
      return preview;
    },
    [commitState, postLineApi]
  );

  const stores = useMemo(() => Object.values(platform.stores), [platform.stores]);

  const syncAllLocalStoresToRemote = useCallback(async () => {
    if (!isFirebaseConfigured()) return;
    const allStores = Object.values(platformRef.current.stores);
    try {
      for (const st of allStores) {
        await pushStoreTenantRemote(st);
      }
      await pushPlatformMetaRemote({
        defaultStoreId: platformRef.current.defaultStoreId || allStores[0]?.id || '',
        storeIds: allStores.map((s) => s.id),
        updatedAt: Date.now(),
      });
        if (![...pendingStores.current.values()].some((entry) => entry.failed)) setSyncError(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setSyncError(msg);
      throw err;
    }
  }, []);

  const resetDemoData = useCallback(() => {
    const sid = activeStoreIdRef.current;
    if (!sid || !platformRef.current.stores[sid]) return;
    const current = platformRef.current.stores[sid];
    const fresh = createStoreTenantSeed({
      id: sid,
      storeName: current.db.settings.storeName,
      storeCode: current.storeCode,
      password: current.storePasswordHint || '1234',
      onboardingCompleted: false,
    });
    commitStore(sid, () => fresh);
    setCurrentEmployeeId(null);
    try {
      window.sessionStorage.removeItem(SESSION_EMP_KEY);
    } catch {
      // ignore
    }
  }, [commitStore]);

  const value: PosContextValue = {
    platform,
    stores,
    activeStoreId,
    activeStore,
    storeNotFound,
    setActiveStoreId,
    db,
    hydrated,
    remoteReady,
    syncError,
    retryStoreSync,
    syncMode,
    syncAllLocalStoresToRemote,
    currentEmployee,
    lowStockProducts,
    unlockWithPattern,
    unlockWithPin,
    verifyManagerPattern,
    logCashDrawerOpen,
    lockSystem,
    createStoreTenant,
    deleteStoreTenant,
    updateStoreMeta,
    updateStoreLineConfig,
    updateStoreFloorplan,
    updateBrandNews,
    verifyStoreOnboardingLogin,
    completeStoreOnboarding,
    updateEmployeeDetails,
    saveShift,
    reviseDineOrder,
    checkoutOrder,
    submitLiffOrder,
    redeemProductWithPoints,
    holdOrder,
    deleteHeldOrder,
    updateOrderStatus,
    markOrderPaid,
    voidOrder,
    updateProduct,
    createProduct,
    deleteProduct,
    upsertCategory,
    deleteCategory,
    upsertModifierGroup,
    deleteModifierGroup,
    upsertTable,
    deleteTable,
    updateSettings,
    upsertVoucherTemplate,
    deleteVoucherTemplate,
    issueVoucherToMembers,
    revokeMemberVoucher,
    upsertMember,
    adjustMemberPoints,
    updateEmployeePattern,
    createEmployee,
    lookupMemberByPhone,
    resolveProductModifiers,
    triggerDailyReportLine,
    triggerLowStockLine,
    resetDemoData,
  };

  return <PosContext.Provider value={value}>{children}</PosContext.Provider>;
}

export function usePos() {
  const ctx = useContext(PosContext);
  if (!ctx) {
    throw new Error('usePos must be used inside PosProvider');
  }
  return ctx;
}
