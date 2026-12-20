import { hashPattern } from './crypto';
import type {
  BrandNewsItem,
  Category,
  DiningTable,
  Employee,
  Member,
  ModifierGroup,
  Order,
  PlatformDatabaseState,
  PointTransaction,
  PosDatabaseState,
  Product,
  StoreSettings,
  StoreTenant,
} from '@/types/pos';

export const DEFAULT_STORE_ID = 'jinshh';
export const STORE_NAME =
  process.env.NEXT_PUBLIC_STORE_NAME || '金山隆蒜味肉羹';

export const DEFAULT_PATTERNS = {
  staff: '0-1-2-5-8',
  manager: '0-3-6-7-8',
} as const;

export const DEFAULT_PINS = {
  staff: '1111',
  manager: '0000',
} as const;

export const INITIAL_MODIFIER_TEMPLATES: ModifierGroup[] = [
  {
    id: 'mod-size',
    name: '份量大小',
    required: true,
    multiSelect: false,
    options: [
      { id: 'sz-small', name: '小碗', priceDelta: 0 },
      { id: 'sz-large', name: '大碗', priceDelta: 15 },
    ],
  },
  {
    id: 'mod-garlic',
    name: '蒜味與香菜',
    required: false,
    multiSelect: true,
    options: [
      { id: 'gl-more', name: '蒜泥加倍', priceDelta: 0 },
      { id: 'gl-none', name: '不加蒜泥', priceDelta: 0 },
      { id: 'gl-no-cilantro', name: '不加香菜', priceDelta: 0 },
      { id: 'gl-spicy', name: '加招牌辣油', priceDelta: 0 },
    ],
  },
  {
    id: 'mod-noodle',
    name: '主食切換',
    required: true,
    multiSelect: false,
    options: [
      { id: 'nd-soup', name: '純羹湯', priceDelta: 0 },
      { id: 'nd-yellow', name: '油麵', priceDelta: 10 },
      { id: 'nd-vermicelli', name: '米粉', priceDelta: 10 },
      { id: 'nd-rice', name: '白飯', priceDelta: 10 },
      { id: 'nd-kway', name: '粄條', priceDelta: 10 },
    ],
  },
  {
    id: 'mod-side-sauce',
    name: '小菜調味',
    required: false,
    multiSelect: true,
    options: [
      { id: 'ss-soy', name: '蒜蓉醬油膏', priceDelta: 0 },
      { id: 'ss-chili', name: '另附辣椒醬', priceDelta: 0 },
      { id: 'ss-ginger', name: '多薑絲', priceDelta: 0 },
    ],
  },
  {
    id: 'mod-drink-ice',
    name: '飲料冰塊',
    required: true,
    multiSelect: false,
    options: [
      { id: 'di-normal', name: '正常冰', priceDelta: 0 },
      { id: 'di-less', name: '少冰', priceDelta: 0 },
      { id: 'di-none', name: '去冰', priceDelta: 0 },
    ],
  },
];

export const INITIAL_CATEGORIES: Category[] = [
  { id: 'cat-thick-soup', name: '招牌蒜味肉羹', sortOrder: 1 },
  { id: 'cat-rice-noodle', name: '飯類與麵食', sortOrder: 2 },
  { id: 'cat-sides', name: '經典小菜', sortOrder: 3 },
  { id: 'cat-drinks', name: '古早味飲品', sortOrder: 4 },
];

export const INITIAL_TABLES: DiningTable[] = [
  { id: 'tbl-1', name: '1桌', seats: 4, active: true, shape: 'square', x: 6, y: 10, width: 17, height: 22 },
  { id: 'tbl-2', name: '2桌', seats: 4, active: true, shape: 'square', x: 10, y: 40, width: 17, height: 22 },
  { id: 'tbl-3', name: '3桌', seats: 2, active: true, shape: 'circle', x: 10, y: 70, width: 16, height: 22 },
  { id: 'tbl-4', name: '4桌', seats: 4, active: true, shape: 'square', x: 30, y: 10, width: 17, height: 22 },
  { id: 'tbl-5', name: '5桌', seats: 6, active: true, shape: 'square', x: 54, y: 10, width: 17, height: 22 },
  { id: 'tbl-6', name: '6桌', seats: 4, active: true, shape: 'square', x: 34, y: 40, width: 17, height: 22 },
  { id: 'tbl-7', name: '7桌', seats: 4, active: true, shape: 'circle', x: 34, y: 70, width: 16, height: 22 },
  { id: 'tbl-8', name: '8桌', seats: 4, active: true, shape: 'circle', x: 56, y: 40, width: 16, height: 22 },
  { id: 'tbl-9', name: '9桌', seats: 6, active: true, shape: 'circle', x: 56, y: 70, width: 16, height: 22 },
  { id: 'tbl-10', name: '10桌', seats: 4, active: true, shape: 'square', x: 77, y: 10, width: 17, height: 22 },
];

export const INITIAL_SETTINGS: StoreSettings = {
  storeName: STORE_NAME,
  storePhone: '02-2498-0000',
  storeAddress: '新北市金山區中山路（金山老街旁）',
  receiptFooter: '感謝光臨金山隆蒜味肉羹，歡迎掃碼加入 LINE 會員集點！',
  isOpen: true,
  businessHoursText: '週一至週日 10:30 - 20:00',
  takeoutEnabled: true,
  takeoutPrepMinutes: 10,
  qrOrderingEnabled: true,
  qrWelcomeNote: '掃碼點餐後免排隊，廚房將立即為您新鮮現煮！',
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
    '一、點數累計規則\n1. 消費累點：會員單筆消費每滿新台幣 20 元即可累積 1 點，未滿部分恕不列入累計。\n2. 主動出示：結帳時請主動出示您的會員條碼或電話號碼以利累點。\n3. 有效期限：點數有效期限為 180 天，自累積當天起算。\n\n二、點數使用與兌換\n1. 會員點數可於結帳時直接折抵消費或於點數獎勵兌換精選餐點。\n2. 兌換贈品以現場實物為準，不得要求更換其他品項或折現。',
  quickNotes: ['不要香菜', '蒜泥多一點', '辣另外放', '湯多一點', '餐具1份', '外帶分開裝'],
};

export const INITIAL_EMPLOYEES: Employee[] = [
  {
    id: 'emp-staff-01',
    name: '林小晴',
    title: '早班店員',
    role: 'staff',
    patternHash: hashPattern(DEFAULT_PATTERNS.staff),
    pinHash: hashPattern(DEFAULT_PINS.staff),
    lineBindCode: 'BIND-EMP-01',
    isStoreManager: false,
    active: true,
  },
  {
    id: 'emp-manager-01',
    name: '陳柏宇',
    title: '門市店長',
    role: 'manager',
    patternHash: hashPattern(DEFAULT_PATTERNS.manager),
    pinHash: hashPattern(DEFAULT_PINS.manager),
    lineBindCode: 'BIND-MGR-01',
    isStoreManager: true,
    active: true,
  },
];

export const INITIAL_PRODUCTS: Product[] = [
  {
    id: 'prd-01',
    categoryId: 'cat-thick-soup',
    name: '招牌蒜味肉羹',
    description: '手切溫體豬赤肉裹薄漿，搭現磨生蒜濃郁湯頭',
    price: 65,
    redeemPoints: 65,
    stock: 80,
    safetyStock: 15,
    modifierGroupIds: ['mod-size', 'mod-noodle', 'mod-garlic'],
    modifiers: [INITIAL_MODIFIER_TEMPLATES[0], INITIAL_MODIFIER_TEMPLATES[2], INITIAL_MODIFIER_TEMPLATES[1]],
    available: true,
  },
  {
    id: 'prd-02',
    categoryId: 'cat-thick-soup',
    name: '綜合花枝肉羹',
    description: '脆彈深海花枝與手打肉羹雙拼',
    price: 80,
    stock: 45,
    safetyStock: 10,
    modifierGroupIds: ['mod-size', 'mod-noodle', 'mod-garlic'],
    modifiers: [INITIAL_MODIFIER_TEMPLATES[0], INITIAL_MODIFIER_TEMPLATES[2], INITIAL_MODIFIER_TEMPLATES[1]],
    available: true,
  },
  {
    id: 'prd-03',
    categoryId: 'cat-thick-soup',
    name: '香酥排骨酥羹',
    description: '秘製醃料現炸排骨酥，湯鮮肉嫩',
    price: 75,
    stock: 8,
    safetyStock: 10,
    modifierGroupIds: ['mod-size', 'mod-noodle', 'mod-garlic'],
    modifiers: [INITIAL_MODIFIER_TEMPLATES[0], INITIAL_MODIFIER_TEMPLATES[2], INITIAL_MODIFIER_TEMPLATES[1]],
    available: true,
  },
  {
    id: 'prd-04',
    categoryId: 'cat-rice-noodle',
    name: '秘製滷肉飯',
    description: '肥瘦黃金比例手切滷肉，膠質黏唇',
    price: 40,
    stock: 60,
    safetyStock: 15,
    modifierGroupIds: ['mod-size'],
    modifiers: [INITIAL_MODIFIER_TEMPLATES[0]],
    available: true,
  },
  {
    id: 'prd-05',
    categoryId: 'cat-rice-noodle',
    name: '古早味乾意麵',
    description: '油蔥豬油拌手工意麵佐豆芽菜',
    price: 45,
    stock: 40,
    safetyStock: 10,
    modifierGroupIds: ['mod-size', 'mod-garlic'],
    modifiers: [INITIAL_MODIFIER_TEMPLATES[0], INITIAL_MODIFIER_TEMPLATES[1]],
    available: true,
  },
  {
    id: 'prd-06',
    categoryId: 'cat-rice-noodle',
    name: '蒜香麻醬麵',
    description: '濃郁芝麻醬搭現磨蒜泥提香',
    price: 55,
    stock: 0,
    safetyStock: 8,
    modifierGroupIds: ['mod-size', 'mod-garlic'],
    modifiers: [INITIAL_MODIFIER_TEMPLATES[0], INITIAL_MODIFIER_TEMPLATES[1]],
    available: true,
  },
  {
    id: 'prd-07',
    categoryId: 'cat-sides',
    name: '燙季節青菜',
    description: '淋上特製蒜蓉油蔥醬',
    price: 40,
    stock: 35,
    safetyStock: 8,
    modifierGroupIds: ['mod-side-sauce'],
    modifiers: [INITIAL_MODIFIER_TEMPLATES[3]],
    available: true,
  },
  {
    id: 'prd-08',
    categoryId: 'cat-sides',
    name: '招牌嘴邊肉',
    description: '每日現燙溫體豬臉頰肉，軟嫩Q彈',
    price: 65,
    stock: 22,
    safetyStock: 6,
    modifierGroupIds: ['mod-side-sauce'],
    modifiers: [INITIAL_MODIFIER_TEMPLATES[3]],
    available: true,
  },
  {
    id: 'prd-09',
    categoryId: 'cat-sides',
    name: '油豆腐雙拼滷蛋',
    description: '老滷汁慢火入味',
    price: 35,
    redeemPoints: 35,
    stock: 5,
    safetyStock: 8,
    modifierGroupIds: ['mod-side-sauce'],
    modifiers: [INITIAL_MODIFIER_TEMPLATES[3]],
    available: true,
  },
  {
    id: 'prd-10',
    categoryId: 'cat-drinks',
    name: '古早味決明子紅茶',
    description: '麥香決明子現煮微糖順口',
    price: 30,
    redeemPoints: 30,
    stock: 50,
    safetyStock: 10,
    modifierGroupIds: ['mod-drink-ice'],
    modifiers: [INITIAL_MODIFIER_TEMPLATES[4]],
    available: true,
  },
  {
    id: 'prd-11',
    categoryId: 'cat-drinks',
    name: '冬瓜檸檬',
    description: '手工冬瓜磚搭現榨檸檬汁',
    price: 45,
    redeemPoints: 45,
    stock: 36,
    safetyStock: 10,
    modifierGroupIds: ['mod-drink-ice'],
    modifiers: [INITIAL_MODIFIER_TEMPLATES[4]],
    available: true,
  },
];

export const INITIAL_MEMBERS: Member[] = [
  {
    id: 'mem-01',
    phone: '0912345678',
    lineUserId: 'U_MOCK_8821A0912',
    name: '王雅婷',
    tier: 'VIP',
    barcodeCode: 'VIP-0912345678',
    vouchers: [
      {
        id: 'vch-1',
        title: '燙季節青菜免費兌換券',
        subtitle: '內用 / 外帶滿百即可使用',
        code: 'JSH-VEG-01',
        status: 'available',
        expiresAt: Date.now() + 86400000 * 45,
      },
    ],
    lineBoundAt: Date.now() - 86400000 * 30,
    points: 120,
    totalSpent: 3600,
    createdAt: Date.now() - 86400000 * 30,
  },
  {
    id: 'mem-02',
    phone: '0987654321',
    lineUserId: 'U_MOCK_3910B0987',
    name: '張家豪',
    tier: 'VIP',
    barcodeCode: 'VIP-0987654321',
    vouchers: [],
    lineBoundAt: Date.now() - 86400000 * 12,
    points: 45,
    totalSpent: 1350,
    createdAt: Date.now() - 86400000 * 12,
  },
];

export const INITIAL_BRAND_NEWS: BrandNewsItem[] = [
  {
    id: 'news-1',
    title: '冬季限定・現磨黑蒜肉羹溫暖上市',
    summary: '嚴選雲林發酵黑蒜熬煮濃醇湯頭，搭配每日現做赤肉羹，點餐享會員雙倍集點。',
    tag: '新品上市',
    publishedAt: Date.now() - 86400000 * 2,
  },
  {
    id: 'news-2',
    title: 'LINE 會員線上外帶免排隊',
    summary: '綁定官方帳號即可透過圖文選單快速外帶下單，到店直接取餐並自動累積點數！',
    tag: '會員福利',
    publishedAt: Date.now() - 86400000 * 7,
  },
];

export const INITIAL_POINT_TRANSACTIONS: PointTransaction[] = [
  {
    id: 'ptx-1',
    memberId: 'mem-01',
    delta: 5,
    balanceAfter: 120,
    reason: '於 金山隆蒜味肉羹，消費 $155，累積了 5 點',
    storeName: '金山隆蒜味肉羹',
    amountSpent: 155,
    kind: 'earn',
    expiresAt: Date.now() + 86400000 * 180,
    orderNumber: '001',
    createdAt: Date.now() - 1000 * 60 * 35,
  },
  {
    id: 'ptx-2',
    memberId: 'mem-02',
    delta: 3,
    balanceAfter: 45,
    reason: '於 金山隆蒜味肉羹，消費 $105，累積了 3 點',
    storeName: '金山隆蒜味肉羹',
    amountSpent: 105,
    kind: 'earn',
    expiresAt: Date.now() + 86400000 * 180,
    orderNumber: '003',
    createdAt: Date.now() - 1000 * 60 * 2,
  },
];

export function createInitialSeedState(): PosDatabaseState {
  const now = Date.now();
  const sampleOrders: Order[] = [
    {
      id: 'ord-seed-1',
      orderNumber: '001',
      type: 'dine-in',
      tableNo: '1桌',
      source: 'pos',
      items: [
        {
          id: 'oi-1',
          productId: 'prd-01',
          productName: '招牌蒜味肉羹',
          unitPrice: 90,
          quantity: 1,
          selectedModifiers: [
            { groupId: 'mod-size', groupName: '份量大小', optionId: 'sz-large', optionName: '大碗', priceDelta: 15 },
            { groupId: 'mod-noodle', groupName: '主食切換', optionId: 'nd-yellow', optionName: '油麵', priceDelta: 10 },
            { groupId: 'mod-garlic', groupName: '蒜味與香菜', optionId: 'gl-more', optionName: '蒜泥加倍', priceDelta: 0 },
          ],
          lineTotal: 90,
        },
        {
          id: 'oi-2',
          productId: 'prd-08',
          productName: '招牌嘴邊肉',
          unitPrice: 65,
          quantity: 1,
          selectedModifiers: [
            { groupId: 'mod-side-sauce', groupName: '小菜調味', optionId: 'ss-soy', optionName: '蒜蓉醬油膏', priceDelta: 0 },
          ],
          lineTotal: 65,
        },
      ],
      subtotal: 155,
      discount: 0,
      pointsUsed: 0,
      pointsEarned: 5,
      total: 155,
      paymentMethod: 'line_pay',
      status: 'completed',
      paid: true,
      staffId: 'emp-staff-01',
      staffName: '林小晴',
      memberId: 'mem-01',
      memberPhone: '0912345678',
      memberName: '王雅婷',
      createdAt: now - 1000 * 60 * 35,
      updatedAt: now - 1000 * 60 * 28,
    },
    {
      id: 'ord-seed-2',
      orderNumber: '002',
      type: 'dine-in',
      tableNo: '2桌',
      source: 'pos',
      items: [
        {
          id: 'oi-3',
          productId: 'prd-04',
          productName: '秘製滷肉飯',
          unitPrice: 55,
          quantity: 2,
          selectedModifiers: [
            { groupId: 'mod-size', groupName: '份量大小', optionId: 'sz-large', optionName: '大碗', priceDelta: 15 },
          ],
          lineTotal: 110,
        },
        {
          id: 'oi-4',
          productId: 'prd-02',
          productName: '綜合花枝肉羹',
          unitPrice: 80,
          quantity: 1,
          selectedModifiers: [
            { groupId: 'mod-size', groupName: '份量大小', optionId: 'sz-small', optionName: '小碗', priceDelta: 0 },
            { groupId: 'mod-noodle', groupName: '主食切換', optionId: 'nd-soup', optionName: '純羹湯', priceDelta: 0 },
          ],
          note: '不要香菜',
          lineTotal: 80,
        },
      ],
      subtotal: 190,
      discount: 0,
      pointsUsed: 0,
      pointsEarned: 6,
      total: 190,
      paymentMethod: 'cash',
      cashReceived: 200,
      changeGiven: 10,
      status: 'preparing',
      paid: true,
      staffId: 'emp-staff-01',
      staffName: '林小晴',
      createdAt: now - 1000 * 60 * 6,
      updatedAt: now - 1000 * 60 * 4,
    },
    {
      id: 'ord-seed-3',
      orderNumber: '003',
      type: 'takeout',
      tableNo: '外帶 #003',
      source: 'liff',
      items: [
        {
          id: 'oi-5',
          productId: 'prd-01',
          productName: '招牌蒜味肉羹',
          unitPrice: 75,
          quantity: 1,
          selectedModifiers: [
            { groupId: 'mod-size', groupName: '份量大小', optionId: 'sz-small', optionName: '小碗', priceDelta: 0 },
            { groupId: 'mod-noodle', groupName: '主食切換', optionId: 'nd-vermicelli', optionName: '米粉', priceDelta: 10 },
          ],
          note: '外帶分開裝',
          lineTotal: 75,
        },
        {
          id: 'oi-6',
          productId: 'prd-10',
          productName: '古早味決明子紅茶',
          unitPrice: 30,
          quantity: 1,
          selectedModifiers: [
            { groupId: 'mod-drink-ice', groupName: '飲料冰塊', optionId: 'di-less', optionName: '少冰', priceDelta: 0 },
          ],
          lineTotal: 30,
        },
      ],
      subtotal: 105,
      discount: 0,
      pointsUsed: 0,
      pointsEarned: 3,
      total: 105,
      paymentMethod: 'line_pay',
      status: 'pending',
      paid: true,
      staffId: 'liff-online',
      staffName: '掃碼線上點餐',
      memberId: 'mem-02',
      memberPhone: '0987654321',
      memberName: '張家豪',
      createdAt: now - 1000 * 60 * 2,
      updatedAt: now - 1000 * 60 * 2,
    },
  ];

  return {
    employees: INITIAL_EMPLOYEES,
    categories: INITIAL_CATEGORIES,
    modifierTemplates: INITIAL_MODIFIER_TEMPLATES,
    products: INITIAL_PRODUCTS,
    tables: INITIAL_TABLES,
    settings: INITIAL_SETTINGS,
    orders: sampleOrders,
    heldOrders: [],
    members: INITIAL_MEMBERS,
    pointTransactions: INITIAL_POINT_TRANSACTIONS,
    auditLogs: [
      {
        id: 'log-seed-1',
        staffId: 'emp-manager-01',
        staffName: '陳柏宇',
        action: 'LOGIN',
        targetId: 'system',
        detail: '金山隆蒜味肉羹 POS 系統初始化完成，預設桌位、菜單與會員點數規則已載入',
        timestamp: now - 1000 * 60 * 60,
      },
    ],
    linePreviews: [],
    orderSequence: 4,
  };
}

export function createStoreTenantSeed(options: {
  id: string;
  storeName: string;
  storeCode: string;
  password: string;
  onboardingCompleted?: boolean;
  emptyMenu?: boolean;
}): StoreTenant {
  const baseDb = createInitialSeedState();
  const safeId = options.id
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '')
    .slice(0, 32) || `store-${Date.now().toString(36)}`;

  const db: PosDatabaseState = options.emptyMenu
    ? {
        ...baseDb,
        employees: [],
        orders: [],
        heldOrders: [],
        members: [],
        pointTransactions: [],
        auditLogs: [],
        linePreviews: [],
        orderSequence: 1,
        settings: {
          ...INITIAL_SETTINGS,
          storeName: options.storeName,
        },
      }
    : {
        ...baseDb,
        settings: {
          ...baseDb.settings,
          storeName: options.storeName,
        },
      };

  return {
    id: safeId,
    storeCode: options.storeCode.trim().toUpperCase(),
    storePasswordHash: hashPattern(options.password.trim()),
    storePasswordHint: options.password.trim(),
    onboardingCompleted: options.onboardingCompleted ?? false,
    createdAt: Date.now(),
    lineConfig: {
      channelId: safeId === DEFAULT_STORE_ID ? '2013297575' : '',
      channelSecret: '',
      channelAccessToken: '',
      liffId:
        safeId === DEFAULT_STORE_ID
          ? process.env.NEXT_PUBLIC_LIFF_ID || '2013297665-QsCWKIfI'
          : '',
      oaBasicId: '',
      managerLineUserId:
        safeId === DEFAULT_STORE_ID ? 'U4eb19e77081da176374f8548c893ba08' : '',
    },
    brandNews: INITIAL_BRAND_NEWS,
    db,
  };
}

export function createInitialPlatformState(): PlatformDatabaseState {
  const defaultStore = createStoreTenantSeed({
    id: DEFAULT_STORE_ID,
    storeName: STORE_NAME,
    storeCode: 'JSH01',
    password: '1234',
    onboardingCompleted: true,
    emptyMenu: false,
  });

  return {
    stores: {
      [defaultStore.id]: defaultStore,
    },
    defaultStoreId: defaultStore.id,
    updatedAt: Date.now(),
  };
}
