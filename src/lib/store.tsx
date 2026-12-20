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
import { hashPattern } from './crypto';
import {
  isFirebaseConfigured,
  pushPosStateRemote,
  subscribePosStateRemote,
} from './firebase';
import {
  buildDailyReportFlexMessage,
  buildLowStockFlexMessage,
  buildReceiptFlexMessage,
} from './lineFlex';
import {
  createInitialSeedState,
  INITIAL_MODIFIER_TEMPLATES,
  INITIAL_POINT_TRANSACTIONS,
  INITIAL_SETTINGS,
  INITIAL_TABLES,
} from './seedData';
import type {
  AuditAction,
  AuditLog,
  Category,
  DiningTable,
  DiscountConfig,
  Employee,
  EmployeeRole,
  HeldOrder,
  LineMessagePreview,
  Member,
  ModifierGroup,
  Order,
  OrderItem,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PointTransaction,
  PosDatabaseState,
  Product,
  StoreSettings,
} from '@/types/pos';

const STORAGE_KEY = 'warmpos_db_v2';
const SESSION_EMP_KEY = 'warmpos_active_employee_id';
const CHANNEL_NAME = 'warmpos_realtime_sync_v1';

interface CheckoutPayload {
  type: OrderType;
  tableNo: string;
  items: OrderItem[];
  discountConfig: DiscountConfig;
  memberPhone?: string;
  memberName?: string;
  pointsToRedeem: number;
  paymentMethod: PaymentMethod;
  cashReceived?: number;
  paid?: boolean;
}

interface CheckoutResult {
  order: Order;
  linePreview: LineMessagePreview | null;
  lowStockTriggered: Product[];
}

interface PosContextValue {
  db: PosDatabaseState;
  hydrated: boolean;
  syncMode: 'firebase' | 'local';
  currentEmployee: Employee | null;
  lowStockProducts: Product[];
  unlockWithPattern: (pattern: string) => Employee | null;
  verifyManagerPattern: (pattern: string) => Employee | null;
  lockSystem: () => void;
  checkoutOrder: (payload: CheckoutPayload) => Promise<CheckoutResult>;
  submitLiffOrder: (payload: {
    tableNo: string;
    type: OrderType;
    items: OrderItem[];
    memberPhone?: string;
    memberName?: string;
    lineUserId?: string;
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
    cashReceived?: number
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
    input: { name: string; title: string; role: EmployeeRole; pattern: string },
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
  const seed = createInitialSeedState();
  return {
    employees: Array.isArray(raw.employees) ? raw.employees : seed.employees,
    categories: Array.isArray(raw.categories) ? raw.categories : seed.categories,
    modifierTemplates: Array.isArray(raw.modifierTemplates)
      ? raw.modifierTemplates
      : INITIAL_MODIFIER_TEMPLATES,
    products: Array.isArray(raw.products) ? raw.products : seed.products,
    tables: Array.isArray(raw.tables) ? raw.tables : INITIAL_TABLES,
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
            : INITIAL_SETTINGS.quickNotes,
        }
      : INITIAL_SETTINGS,
    orders: Array.isArray(raw.orders) ? raw.orders : seed.orders,
    heldOrders: Array.isArray(raw.heldOrders) ? raw.heldOrders : [],
    members: Array.isArray(raw.members) ? raw.members : seed.members,
    pointTransactions: Array.isArray(raw.pointTransactions)
      ? raw.pointTransactions
      : INITIAL_POINT_TRANSACTIONS,
    auditLogs: Array.isArray(raw.auditLogs) ? raw.auditLogs : seed.auditLogs,
    linePreviews: Array.isArray(raw.linePreviews) ? raw.linePreviews : [],
    orderSequence: typeof raw.orderSequence === 'number' ? raw.orderSequence : seed.orderSequence,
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
  if (discountConfig.type === 'percent' && discountConfig.value > 0) {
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
  const [db, setDb] = useState<PosDatabaseState>(() => createInitialSeedState());
  const [hydrated, setHydrated] = useState(false);
  const [currentEmployeeId, setCurrentEmployeeId] = useState<string | null>(null);
  const syncMode: 'firebase' | 'local' = isFirebaseConfigured() ? 'firebase' : 'local';

  const channelRef = useRef<BroadcastChannel | null>(null);
  const dbRef = useRef<PosDatabaseState>(db);
  dbRef.current = db;

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = normalizePosState(JSON.parse(saved) as Partial<PosDatabaseState>);
        setDb(parsed);
        dbRef.current = parsed;
      } else {
        const seed = createInitialSeedState();
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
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
        if (event.data?.type === 'STATE_UPDATE' && event.data.payload) {
          setDb(normalizePosState(event.data.payload as Partial<PosDatabaseState>));
        }
      };
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          setDb(normalizePosState(JSON.parse(e.newValue) as Partial<PosDatabaseState>));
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
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured()) return;
    const unsub = subscribePosStateRemote(
      (remoteState) => {
        const normalized = normalizePosState(remoteState);
        setDb(normalized);
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
        } catch {
          // ignore quota error
        }
      },
      (err) => {
        console.warn('Firestore sync warning:', err.message);
      }
    );
    return () => {
      unsub?.();
    };
  }, []);

  const commitState = useCallback((updater: (prev: PosDatabaseState) => PosDatabaseState) => {
    const next = updater(dbRef.current);
    dbRef.current = next;
    setDb(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      channelRef.current?.postMessage({ type: 'STATE_UPDATE', payload: next });
    } catch {
      // ignore storage errors
    }
    if (isFirebaseConfigured()) {
      void pushPosStateRemote(next).catch((err) => {
        console.warn('Firestore push failed:', err);
      });
    }
    return next;
  }, []);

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

  const verifyManagerPattern = useCallback((pattern: string): Employee | null => {
    const targetHash = hashPattern(pattern);
    return (
      dbRef.current.employees.find(
        (emp) => emp.active && emp.patternHash === targetHash
      ) ?? null
    );
  }, []);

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
            boundMember = {
              ...existing,
              points: newPoints,
              totalSpent: existing.totalSpent + total,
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
          source: 'pos',
          items: payload.items,
          subtotal,
          discount,
          discountConfig: payload.discountConfig,
          pointsUsed,
          pointsEarned,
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

      const receiptFlex = buildReceiptFlexMessage(createdOrder, updatedMemberPoints);
      const receiptPreview = await postLineApi(
        '/api/line/send-receipt',
        {
          order: createdOrder,
          memberPointsTotal: updatedMemberPoints,
          lineUserId: createdOrder.memberPhone
            ? dbRef.current.members.find((m) => m.phone === createdOrder.memberPhone)?.lineUserId
            : undefined,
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
    }): Promise<Order> => {
      const now = Date.now();
      const settings = dbRef.current.settings;
      const { subtotal, total, pointsEarned } = calculateOrderTotals(
        payload.items,
        { type: 'none', value: 0 },
        0,
        settings.pointsEarnPerAmount,
        settings.pointsRedeemValue
      );
      let createdOrder!: Order;

      try {
        await fetch('/api/liff/order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } catch {
        // continue gracefully
      }

      commitState((prev) => {
        const seqStr = String(prev.orderSequence).padStart(3, '0');
        const nextProducts = prev.products.map((prod) => {
          const orderedQty = payload.items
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
          const itemPointsRedeemed = payload.items.reduce(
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
                reason: `外帶點餐集點 (#${seqStr})`,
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
          items: payload.items,
          subtotal,
          discount: 0,
          pointsUsed: payload.items.reduce((sum, i) => sum + (i.redeemWithPoints || 0), 0),
          pointsEarned,
          total,
          paymentMethod: 'line_pay',
          status: 'pending',
          paid: settings.checkoutTiming === 'pay_first',
          staffId: 'liff-online',
          staffName: 'LINE 外帶點餐',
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
    (orderId: string, paymentMethod: PaymentMethod, cashReceived?: number) => {
      commitState((prev) => ({
        ...prev,
        orders: prev.orders.map((ord) =>
          ord.id === orderId
            ? {
                ...ord,
                paid: true,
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
      }));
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
        saved = {
          id: makeId('mem'),
          phone: input.phone.trim(),
          name: input.name.trim() || `會員 ${input.phone.slice(-4)}`,
          lineUserId: input.lineUserId,
          points: 0,
          totalSpent: 0,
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
      input: { name: string; title: string; role: EmployeeRole; pattern: string },
      manager: Employee
    ) => {
      const newEmp: Employee = {
        id: makeId('emp'),
        name: input.name.trim(),
        title: input.title.trim() || (input.role === 'manager' ? '值班店長' : '門市夥伴'),
        role: input.role,
        patternHash: hashPattern(input.pattern),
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

      const preview = await postLineApi(
        '/api/line/notify-manager',
        {
          kind: 'daily_report',
          report: {
            dateLabel,
            totalRevenue,
            orderCount,
            avgOrderValue,
            voidCount: voidOrders.length,
            voidAmount,
            topProducts,
          },
          flexPayload,
        },
        {
          id: makeId('line'),
          kind: 'daily_report',
          recipient: '門市店長 LINE',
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
          `推播打烊日報表至店長 LINE (營收 NT$${totalRevenue} / ${orderCount} 單)`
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
      const preview = await postLineApi(
        '/api/line/notify-manager',
        {
          kind: 'low_stock',
          products: low,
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

  const resetDemoData = useCallback(() => {
    const fresh = createInitialSeedState();
    commitState(() => fresh);
    setCurrentEmployeeId(null);
    try {
      window.sessionStorage.removeItem(SESSION_EMP_KEY);
    } catch {
      // ignore
    }
  }, [commitState]);

  const value: PosContextValue = {
    db,
    hydrated,
    syncMode,
    currentEmployee,
    lowStockProducts,
    unlockWithPattern,
    verifyManagerPattern,
    lockSystem,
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
