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
import { createInitialSeedState } from './seedData';
import type {
  AuditAction,
  AuditLog,
  DiscountConfig,
  Employee,
  EmployeeRole,
  HeldOrder,
  LineMessagePreview,
  Member,
  Order,
  OrderItem,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PosDatabaseState,
  Product,
} from '@/types/pos';

const STORAGE_KEY = 'warmpos_db_v1';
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
  voidOrder: (orderId: string, reason: string, manager: Employee) => void;
  updateProduct: (
    productId: string,
    patch: Partial<Pick<Product, 'price' | 'stock' | 'safetyStock' | 'available'>>,
    manager: Employee,
    auditAction?: AuditAction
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

export function calculateOrderTotals(
  items: OrderItem[],
  discountConfig: DiscountConfig,
  pointsToRedeem: number
) {
  const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
  let discount = 0;
  if (discountConfig.type === 'percent' && discountConfig.value > 0) {
    discount = Math.round(subtotal * (Math.min(100, discountConfig.value) / 100));
  } else if (discountConfig.type === 'fixed' && discountConfig.value > 0) {
    discount = Math.min(subtotal, Math.round(discountConfig.value));
  }
  const afterDiscount = Math.max(0, subtotal - discount);
  const pointsUsed = Math.min(afterDiscount, Math.max(0, Math.floor(pointsToRedeem)));
  const total = Math.max(0, afterDiscount - pointsUsed);
  const pointsEarned = Math.floor(total / 30);
  return { subtotal, discount, pointsUsed, total, pointsEarned };
}

export function PosProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<PosDatabaseState>(() => createInitialSeedState());
  const [hydrated, setHydrated] = useState(false);
  const [currentEmployeeId, setCurrentEmployeeId] = useState<string | null>(null);
  const syncMode: 'firebase' | 'local' = isFirebaseConfigured() ? 'firebase' : 'local';

  const channelRef = useRef<BroadcastChannel | null>(null);
  const dbRef = useRef<PosDatabaseState>(db);
  dbRef.current = db;

  // Load initial state from localStorage and sessionStorage
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as PosDatabaseState;
        if (parsed && Array.isArray(parsed.products) && Array.isArray(parsed.employees)) {
          setDb(parsed);
          dbRef.current = parsed;
        }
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

  // Cross-tab BroadcastChannel + storage event listener
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if ('BroadcastChannel' in window) {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      channelRef.current = ch;
      ch.onmessage = (event) => {
        if (event.data?.type === 'STATE_UPDATE' && event.data.payload) {
          setDb(event.data.payload as PosDatabaseState);
        }
      };
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          setDb(JSON.parse(e.newValue) as PosDatabaseState);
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

  // Firebase Firestore live subscription when configured
  useEffect(() => {
    if (!isFirebaseConfigured()) return;
    const unsub = subscribePosStateRemote(
      (remoteState) => {
        setDb(remoteState);
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(remoteState));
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
        (emp) => emp.active && emp.role === 'manager' && emp.patternHash === targetHash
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
      const now = Date.now();
      const { subtotal, discount, pointsUsed, total, pointsEarned } =
        calculateOrderTotals(payload.items, payload.discountConfig, payload.pointsToRedeem);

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
        let boundMember: Member | undefined;
        const phone = payload.memberPhone?.trim();

        if (phone) {
          const existing = prev.members.find((m) => m.phone === phone);
          if (existing) {
            const newPoints = Math.max(0, existing.points - pointsUsed + pointsEarned);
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
        }

        createdOrder = {
          id: makeId('ord'),
          orderNumber: seqStr,
          type: payload.type,
          tableNo:
            payload.type === 'dine-in'
              ? payload.tableNo || 'A1'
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
          cashReceived: payload.cashReceived,
          changeGiven:
            payload.paymentMethod === 'cash' && typeof payload.cashReceived === 'number'
              ? Math.max(0, payload.cashReceived - total)
              : undefined,
          status: 'pending',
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
          orders: [createdOrder, ...prev.orders],
          orderSequence: prev.orderSequence + 1,
        };
      });

      // Trigger LINE electronic receipt API (live or mock)
      let receiptPreview: LineMessagePreview | null = null;
      const receiptFlex = buildReceiptFlexMessage(createdOrder, updatedMemberPoints);
      receiptPreview = await postLineApi(
        '/api/line/send-receipt',
        {
          order: createdOrder,
          memberPointsTotal: updatedMemberPoints,
          lineUserId: createdOrder.memberPhone
            ? `U_LINE_${createdOrder.memberPhone.slice(-4)}`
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

      // Auto-trigger low stock alert if any product newly dropped to/below safety threshold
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
    }): Promise<Order> => {
      const now = Date.now();
      const { subtotal, total, pointsEarned } = calculateOrderTotals(
        payload.items,
        { type: 'none', value: 0 },
        0
      );
      let createdOrder!: Order;

      // Call server API route for LIFF validation & logging
      try {
        await fetch('/api/liff/order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } catch {
        // continue gracefully in offline demo mode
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

        createdOrder = {
          id: makeId('ord-liff'),
          orderNumber: seqStr,
          type: payload.type,
          tableNo: payload.type === 'dine-in' ? payload.tableNo : `LIFF 外帶 #${seqStr}`,
          source: 'liff',
          items: payload.items,
          subtotal,
          discount: 0,
          pointsUsed: 0,
          pointsEarned,
          total,
          paymentMethod: 'line_pay',
          status: 'pending',
          staffId: 'liff-online',
          staffName: 'LINE LIFF 線上點餐',
          memberPhone: payload.memberPhone,
          memberName: payload.memberName || 'LINE 顧客',
          createdAt: now,
          updatedAt: now,
        };

        return {
          ...prev,
          products: nextProducts,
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
        label: payload.label.trim() || (payload.type === 'dine-in' ? `桌號 ${payload.tableNo}` : '外帶暫存'),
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

  const voidOrder = useCallback(
    (orderId: string, reason: string, manager: Employee) => {
      commitState((prev) => {
        const target = prev.orders.find((o) => o.id === orderId);
        if (!target || target.status === 'voided') return prev;

        // Restore product stock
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
      patch: Partial<Pick<Product, 'price' | 'stock' | 'safetyStock' | 'available'>>,
      manager: Employee,
      auditAction: AuditAction = 'UPDATE_PRODUCT'
    ) => {
      commitState((prev) => {
        const target = prev.products.find((p) => p.id === productId);
        if (!target) return prev;
        const nextProducts = prev.products.map((p) =>
          p.id === productId ? { ...p, ...patch } : p
        );
        const changes: string[] = [];
        if (typeof patch.price === 'number' && patch.price !== target.price) {
          changes.push(`價格 NT$${target.price}→NT$${patch.price}`);
        }
        if (typeof patch.stock === 'number' && patch.stock !== target.stock) {
          changes.push(`庫存 ${target.stock}→${patch.stock}`);
        }
        if (typeof patch.safetyStock === 'number' && patch.safetyStock !== target.safetyStock) {
          changes.push(`安全庫存 ${target.safetyStock}→${patch.safetyStock}`);
        }
        if (typeof patch.available === 'boolean' && patch.available !== target.available) {
          changes.push(patch.available ? '上架' : '停售');
        }
        return {
          ...prev,
          products: nextProducts,
          auditLogs: appendAudit(
            prev.auditLogs,
            manager,
            auditAction,
            productId,
            `調整商品「${target.name}」：${changes.join('、') || '狀態更新'}`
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
    holdOrder,
    deleteHeldOrder,
    updateOrderStatus,
    voidOrder,
    updateProduct,
    updateEmployeePattern,
    createEmployee,
    lookupMemberByPhone,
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
