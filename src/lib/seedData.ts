import { hashPattern } from './crypto';
import type {
  BrandNewsItem,
  Category,
  DiningTable,
  Employee,
  Member,
  ModifierGroup,
  PlatformDatabaseState,
  PointTransaction,
  PosDatabaseState,
  Product,
  StoreSettings,
  StoreTenant,
} from '@/types/pos';

export const DEFAULT_STORE_ID = '';
export const STORE_NAME = 'WarmPOS';

export const INITIAL_MODIFIER_TEMPLATES: ModifierGroup[] = [];
export const INITIAL_CATEGORIES: Category[] = [];
export const INITIAL_TABLES: DiningTable[] = [];
export const INITIAL_EMPLOYEES: Employee[] = [];
export const INITIAL_PRODUCTS: Product[] = [];
export const INITIAL_MEMBERS: Member[] = [];
export const INITIAL_BRAND_NEWS: BrandNewsItem[] = [];
export const INITIAL_POINT_TRANSACTIONS: PointTransaction[] = [];

export const INITIAL_SETTINGS: StoreSettings = {
  storeName: '',
  storePhone: '',
  storeAddress: '',
  receiptFooter: '感謝您的光臨，歡迎加入 LINE 會員累積點數！',
  isOpen: true,
  businessHoursText: '10:00 - 21:00',
  takeoutEnabled: true,
  takeoutPrepMinutes: 15,
  qrOrderingEnabled: true,
  qrWelcomeNote: '線上點餐免排隊，完成後廚房將立即製作！',
  checkoutTiming: 'pay_first',
  enabledPayments: {
    cash: true,
    card: true,
    line_pay: true,
  },
  kdsEnabled: true,
  kdsWarnMinutes: 5,
  kdsSoundEnabled: true,
  printerEnabled: false,
  printerName: '尚未配對出單機',
  cashDrawerEnabled: false,
  cashDrawerPulseOnCash: true,
  pointsEarnPerAmount: 20,
  pointsRedeemValue: 1,
  minRedeemOrderTotal: 0,
  pointsRulesText:
    '一、點數累計規則\n1. 消費累點：會員單筆消費每滿新台幣 20 元即可累積 1 點，未滿部分恕不列入累計。\n2. 主動出示：結帳時請主動出示您的會員條碼或電話號碼以利累點。\n3. 有效期限：點數有效期限為 180 天，自累積當天起算。\n\n二、點數使用與兌換\n1. 會員點數可於結帳時直接折抵消費或於點數獎勵兌換指定商品。\n2. 兌換贈品以現場實物為準，不得要求更換其他品項或折現。',
  quickNotes: [],
};

export function createInitialSeedState(storeName = ''): PosDatabaseState {
  return {
    employees: [],
    categories: [],
    modifierTemplates: [],
    products: [],
    tables: [],
    settings: {
      ...INITIAL_SETTINGS,
      storeName,
    },
    orders: [],
    heldOrders: [],
    members: [],
    pointTransactions: [],
    auditLogs: [],
    linePreviews: [],
    orderSequence: 1,
  };
}

export function createStoreTenantSeed(options: {
  id: string;
  storeName: string;
  storeCode: string;
  password: string;
  onboardingCompleted?: boolean;
}): StoreTenant {
  const safeId =
    options.id
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '')
      .slice(0, 32) || `store-${Date.now().toString(36)}`;

  return {
    id: safeId,
    storeCode: options.storeCode.trim().toUpperCase(),
    storePasswordHash: hashPattern(options.password.trim()),
    storePasswordHint: options.password.trim(),
    onboardingCompleted: options.onboardingCompleted ?? false,
    createdAt: Date.now(),
    lineConfig: {
      channelId: '',
      channelSecret: '',
      channelAccessToken: '',
      liffId: '',
      oaBasicId: '',
      managerLineUserId: '',
    },
    brandNews: [],
    db: createInitialSeedState(options.storeName.trim()),
  };
}

export function createInitialPlatformState(): PlatformDatabaseState {
  return {
    stores: {},
    defaultStoreId: '',
    updatedAt: Date.now(),
  };
}
