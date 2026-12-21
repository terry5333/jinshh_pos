export type EmployeeRole = 'staff' | 'manager';

export interface Employee {
  id: string;
  name: string;
  title: string;
  role: EmployeeRole;
  patternHash: string;
  pinHash?: string;
  lineUserId?: string;
  lineDisplayName?: string;
  lineBindCode?: string;
  isStoreManager?: boolean;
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
  imageUrl?: string;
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
  voucherId?: string;
  id: string;
  productId: string;
  productName: string;
  unitPrice: number;
  originalUnitPrice?: number;
  isComplimentary?: boolean;
  quantity: number;
  selectedModifiers: SelectedModifier[];
  note?: string;
  redeemWithPoints?: number;
  lineTotal: number;
}

export type OrderType = 'dine-in' | 'takeout';
export type PaymentMethod = 'cash' | 'card' | 'line_pay';
export type OrderStatus = 'pending' | 'preparing' | 'completed' | 'voided';
export type OrderSource = 'pos' | 'liff' | 'phone';

export interface DiscountConfig {
  type: 'none' | 'percent' | 'fixed' | 'comp';
  value: number;
  reason?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  type: OrderType;
  tableNo: string;
  source?: OrderSource;
  customerName?: string;
  customerPhone?: string;
  pickupAt?: number;
  needsUtensils?: boolean;
  takeoutAnswers?: { question: string; answer: string }[];
  items: OrderItem[];
  subtotal: number;
  discount: number;
  discountConfig?: DiscountConfig;
  pointsUsed: number;
  pointsEarned: number;
  appliedVoucherId?: string;
  total: number;
  paymentMethod: PaymentMethod;
  cashReceived?: number;
  changeGiven?: number;
  status: OrderStatus;
  paid?: boolean;
  paidAt?: number;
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
  storeName?: string;
  amountSpent?: number;
  kind?: 'earn' | 'redeem' | 'adjust';
  expiresAt?: number;
  createdAt: number;
}

export type VoucherConditionType = 'unconditional' | 'conditional';
export type VoucherRewardType = 'fixed_discount' | 'percent_discount' | 'free_item';

export interface VoucherTemplate {
  freeProductId?: string;
  id: string;
  title: string;
  subtitle: string;
  codePrefix: string;
  conditionType: VoucherConditionType;
  minSpend: number;
  conditionNote?: string;
  rewardType: VoucherRewardType;
  rewardValue: number;
  validDays: number;
  autoGrantOnRegister?: boolean;
  active: boolean;
  createdAt: number;
}

export interface GiftVoucher {
  freeProductId?: string;
  id: string;
  templateId?: string;
  title: string;
  subtitle: string;
  code: string;
  conditionType?: VoucherConditionType;
  minSpend?: number;
  conditionNote?: string;
  rewardType?: VoucherRewardType;
  rewardValue?: number;
  status: 'available' | 'used' | 'expired';
  expiresAt: number;
  createdAt?: number;
}

export interface BrandNewsItem {
  id: string;
  title: string;
  summary: string;
  tag: string;
  publishedAt: number;
}

export interface Member {
  id: string;
  phone: string;
  lineUserId?: string;
  name: string;
  tier?: string;
  barcodeCode?: string;
  vouchers?: GiftVoucher[];
  lineBoundAt?: number;
  points: number;
  totalSpent: number;
  createdAt: number;
}

export interface DiningTable {
  id: string;
  name: string;
  seats: number;
  active: boolean;
  shape?: 'square' | 'circle';
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

export interface StoreSettings {
  storeName: string;
  storePhone: string;
  storeAddress: string;
  receiptFooter: string;
  coverImageUrl?: string;
  isOpen: boolean;
  businessHoursText: string;
  takeoutEnabled: boolean;
  takeoutPrepMinutes: number;
  membershipEnabled?: boolean;
  storeAnnouncement?: string;
  takeoutQuestions?: { id: string; label: string; options: string[]; required: boolean }[];
  qrOrderingEnabled: boolean;
  qrWelcomeNote: string;
  checkoutTiming: 'pay_first' | 'pay_after';
  enabledPayments: {
    cash: boolean;
    card: boolean;
    line_pay: boolean;
  };
  kdsEnabled?: boolean;
  kdsWarnMinutes: number;
  kdsSoundEnabled: boolean;
  printerEnabled?: boolean;
  printerName?: string;
  printerIp?: string;
  printerPort?: number;
  cashDrawerEnabled?: boolean;
  cashDrawerPulseOnCash?: boolean;
  pointsEarnPerAmount: number;
  pointsRedeemValue: number;
  minRedeemOrderTotal?: number;
  pointsRulesText?: string;
  voucherTemplates?: VoucherTemplate[];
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
  | 'SETUP_ONBOARDING'
  | 'UPDATE_FLOORPLAN'
  | 'LINE_RICHMENU_SYNC'
  | 'BIND_LINE_STAFF'
  | 'OPEN_CASH_DRAWER'
  | 'ADMIN_STORE_UPDATE'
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

export interface StoreLineConfig {
  channelId: string;
  channelSecret: string;
  channelAccessToken: string;
  liffId: string;
  oaBasicId?: string;
  managerLineUserId?: string;
  preBindRichMenuId?: string;
  postBindRichMenuId?: string;
  preBindRichMenuJson?: string;
  postBindRichMenuJson?: string;
  preBindImageDataUrl?: string;
  postBindImageDataUrl?: string;
  richMenuSyncedAt?: number;
}

export interface ShiftRecord {
  id: string;
  startedAt: number;
  endedAt?: number;
  openingCash: number;
  closingCash?: number;
}

export interface PosDatabaseState {
  shifts?: ShiftRecord[];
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

export interface StoreTenant {
  id: string;
  storeCode: string;
  storePasswordHash: string;
  storePasswordHint?: string;
  onboardingCompleted: boolean;
  createdAt: number;
  lineConfig: StoreLineConfig;
  brandNews: BrandNewsItem[];
  db: PosDatabaseState;
}

export interface PlatformDatabaseState {
  stores: Record<string, StoreTenant>;
  defaultStoreId: string;
  updatedAt: number;
}
