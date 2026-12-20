export type EmployeeRole = 'staff' | 'manager';

export interface Employee {
  id: string;
  name: string;
  title: string;
  role: EmployeeRole;
  patternHash: string;
  active: boolean;
}

export interface Category {
  id: string;
  name: string;
  sortOrder: number;
}

export interface ModifierOption {
  id: string;
  name: string;
  priceDelta: number;
}

export interface ModifierGroup {
  id: string;
  name: string;
  required: boolean;
  multiSelect: boolean;
  options: ModifierOption[];
}

export interface Product {
  id: string;
  categoryId: string;
  name: string;
  description?: string;
  price: number;
  redeemPoints?: number;
  stock: number;
  safetyStock: number;
  modifiers: ModifierGroup[];
  modifierGroupIds?: string[];
  available: boolean;
}

export interface SelectedModifier {
  groupId: string;
  groupName: string;
  optionId: string;
  optionName: string;
  priceDelta: number;
}

export interface OrderItem {
  id: string;
  productId: string;
  productName: string;
  unitPrice: number;
  quantity: number;
  selectedModifiers: SelectedModifier[];
  note?: string;
  redeemWithPoints?: number;
  lineTotal: number;
}

export type OrderType = 'dine-in' | 'takeout';
export type PaymentMethod = 'cash' | 'card' | 'line_pay';
export type OrderStatus = 'pending' | 'preparing' | 'completed' | 'voided';
export type OrderSource = 'pos' | 'liff';

export interface DiscountConfig {
  type: 'none' | 'percent' | 'fixed';
  value: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  type: OrderType;
  tableNo: string;
  source?: OrderSource;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  discountConfig?: DiscountConfig;
  pointsUsed: number;
  pointsEarned: number;
  total: number;
  paymentMethod: PaymentMethod;
  cashReceived?: number;
  changeGiven?: number;
  status: OrderStatus;
  paid?: boolean;
  voidReason?: string;
  voidedBy?: string;
  voidedAt?: number;
  staffId: string;
  staffName: string;
  memberId?: string;
  memberPhone?: string;
  memberName?: string;
  createdAt: number;
  updatedAt: number;
}

export interface HeldOrder {
  id: string;
  label: string;
  type: OrderType;
  tableNo: string;
  items: OrderItem[];
  discountConfig: DiscountConfig;
  memberPhone?: string;
  staffId: string;
  staffName: string;
  heldAt: number;
}

export interface PointTransaction {
  id: string;
  memberId: string;
  delta: number;
  balanceAfter: number;
  reason: string;
  orderNumber?: string;
  createdAt: number;
}

export interface Member {
  id: string;
  phone: string;
  lineUserId?: string;
  name: string;
  points: number;
  totalSpent: number;
  createdAt: number;
}

export interface DiningTable {
  id: string;
  name: string;
  seats: number;
  active: boolean;
}

export interface StoreSettings {
  storeName: string;
  storePhone: string;
  storeAddress: string;
  receiptFooter: string;
  isOpen: boolean;
  businessHoursText: string;
  takeoutEnabled: boolean;
  takeoutPrepMinutes: number;
  qrOrderingEnabled: boolean;
  qrWelcomeNote: string;
  checkoutTiming: 'pay_first' | 'pay_after';
  enabledPayments: {
    cash: boolean;
    card: boolean;
    line_pay: boolean;
  };
  kdsWarnMinutes: number;
  kdsSoundEnabled: boolean;
  pointsEarnPerAmount: number;
  pointsRedeemValue: number;
  quickNotes: string[];
}

export type AuditAction =
  | 'LOGIN'
  | 'SHIFT_SWITCH'
  | 'VOID_ORDER'
  | 'UPDATE_PRODUCT'
  | 'CREATE_PRODUCT'
  | 'DELETE_PRODUCT'
  | 'UPDATE_CATEGORY'
  | 'UPDATE_MODIFIER'
  | 'UPDATE_SETTINGS'
  | 'UPDATE_MEMBER_POINTS'
  | 'RESTOCK_PRODUCT'
  | 'UPDATE_PATTERN'
  | 'CREATE_EMPLOYEE'
  | 'LINE_DAILY_REPORT'
  | 'LINE_LOW_STOCK'
  | 'RESET_DEMO';

export interface AuditLog {
  id: string;
  staffId: string;
  staffName: string;
  action: AuditAction;
  targetId: string;
  detail: string;
  timestamp: number;
}

export interface LineMessagePreview {
  id: string;
  kind: 'receipt' | 'low_stock' | 'daily_report';
  recipient: string;
  mode: 'mock' | 'live';
  sentAt: number;
  flexPayload: Record<string, unknown>;
  summary: string;
}

export interface PosDatabaseState {
  employees: Employee[];
  categories: Category[];
  modifierTemplates: ModifierGroup[];
  products: Product[];
  tables: DiningTable[];
  settings: StoreSettings;
  orders: Order[];
  heldOrders: HeldOrder[];
  members: Member[];
  pointTransactions: PointTransaction[];
  auditLogs: AuditLog[];
  linePreviews: LineMessagePreview[];
  orderSequence: number;
}
