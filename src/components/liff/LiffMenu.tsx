'use client';

import React, { memo, useDeferredValue, useMemo, useState } from 'react';
import {
  AlertCircle,
  Clock,
  Gift,
  LayoutGrid,
  MapPin,
  Plus,
  ReceiptText,
  Search,
  ShoppingBag,
  Store,
  UtensilsCrossed,
  UserRound,
  X,
} from 'lucide-react';
import type { Category, OrderType, Product, StoreSettings } from '@/types/pos';
import { FoodIllustration } from './FoodIllustration';
import styles from './liff.module.css';

function ProductPhoto({ product, index }: { product: Product; index: number }) {
  const [failedUrl, setFailedUrl] = useState<string>();
  return product.imageUrl && failedUrl !== product.imageUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={product.imageUrl} alt="" loading={index < 4 ? 'eager' : 'lazy'} decoding="async" onError={() => setFailedUrl(product.imageUrl)} />
  ) : (
    <FoodIllustration variant={index} />
  );
}

const MenuProductCard = memo(function MenuProductCard({ product: p, index, qty, browseOnly, onProduct }: {
  product: Product; index: number; qty: number; browseOnly: boolean; onProduct: (p: Product) => void;
}) {
  const soldOut = p.stock <= 0;
  return <button type="button" disabled={soldOut && !browseOnly} onClick={() => onProduct(p)} className={styles.product}>
    <div className={styles.productImage}>
      <ProductPhoto product={p} index={index} />
      {soldOut && <span className={styles.soldOut}>已售完</span>}
      {!browseOnly && qty > 0 && <span className={styles.selectedQty}>已選 {qty}</span>}
    </div>
    <div className={styles.productBody}>
      <h3>{p.name}</h3>{p.description && <p>{p.description}</p>}
      <div className={styles.productBottom}><strong>NT$ {p.price.toLocaleString()}</strong>
        {!soldOut && !browseOnly && <span className={styles.add} aria-hidden="true"><Plus size={19} /></span>}
      </div>
    </div>
  </button>;
});

interface LiffMenuProps {
  storeTitle: string;
  settings: Pick<
    StoreSettings,
    'coverImageUrl' | 'isOpen' | 'qrWelcomeNote' | 'takeoutPrepMinutes' | 'membershipEnabled' | 'storeAnnouncement'
  > & {
    checkoutTiming?: StoreSettings['checkoutTiming'];
  };
  categories: Category[];
  products: Product[];
  activeCat: string;
  setActiveCat: (id: string) => void;
  orderType: OrderType;
  setOrderType: (type: OrderType) => void;
  tableNo: string;
  setTableNo: (value: string) => void;
  tables: { id: string; name: string; active: boolean }[];
  isTableQrMode?: boolean;
  hideModeSwitcher?: boolean;
  browseOnly?: boolean;
  browseOnlyReason?: string;
  orderSubTab?: 'menu' | 'orders';
  onChangeOrderSubTab?: (tab: 'menu' | 'orders') => void;
  ordersCount?: number;
  ordersContent?: React.ReactNode;
  memberPoints?: number;
  quantities: Map<string, number>;
  totalQty: number;
  totalAmount: number;
  onMember: () => void;
  onProduct: (product: Product) => void;
  onCart: () => void;
  orderNotice?: React.ReactNode;
}

export function LiffMenu(props: LiffMenuProps) {
  const {
    storeTitle,
    settings,
    categories,
    products,
    activeCat,
    setActiveCat,
    orderType,
    setOrderType,
    tableNo,
    setTableNo,
    tables,
    isTableQrMode = false,
    hideModeSwitcher = false,
    browseOnly = false,
    browseOnlyReason,
    orderSubTab = 'menu',
    onChangeOrderSubTab,
    ordersCount = 0,
    ordersContent,
    memberPoints,
    quantities,
    totalQty,
    totalAmount,
    onMember,
    onProduct,
    onCart,
    orderNotice,
  } = props;
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [failedCover, setFailedCover] = useState<string>();
  const visible = useMemo(() => {
    const term = deferredQuery.trim().toLocaleLowerCase();
    return products.filter(
      (p) => !term || `${p.name} ${p.description || ''}`.toLocaleLowerCase().includes(term)
    );
  }, [products, deferredQuery]);
  const coverUrl = settings.coverImageUrl?.trim();
  const cover = coverUrl !== failedCover ? coverUrl : undefined;

  return (
    <main className={styles.menuPage}>
      <div className={styles.shell}>
        <header className={styles.topbar}>
          <div className={styles.brand}>
            <span className={styles.brandMark} aria-hidden="true">
              <UtensilsCrossed size={21} />
            </span>
            <div className={styles.brandText}>
              <span>{isTableQrMode ? `內用掃碼 · ${tableNo}` : '門市線上點餐'}</span>
              <strong>{storeTitle}</strong>
            </div>
          </div>
          {settings.membershipEnabled !== false && <button type="button" className={styles.memberButton} onClick={onMember}>
            {memberPoints === undefined ? <UserRound size={17} /> : <Gift size={17} />}
            <span>
              {memberPoints === undefined ? '會員中心' : `${memberPoints.toLocaleString()} 點`}
            </span>
          </button>}
        </header>

        <section className={`${styles.hero} ${cover ? styles.heroPhoto : ''}`}>
          {cover && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                className={styles.cover}
                src={cover}
                alt=""
                onError={() => setFailedCover(cover)}
              />
              <div className={styles.coverShade} />
            </>
          )}
          {!cover && <FoodIllustration className={styles.heroArt} />}
          <div className={styles.heroContent}>
            <span className={styles.status}>
              <i className={settings.isOpen && !browseOnly ? '' : styles.closedDot} />
              {!settings.isOpen ? '目前休息中' : browseOnly ? '僅供瀏覽菜單' : '營業中'}
            </span>
            <h1>{orderSubTab === 'orders' ? '我的訂單進度' : '今天想吃什麼？'}</h1>
            <p>
              {orderSubTab === 'orders'
                ? '即時追蹤餐點製作狀態與櫃檯結帳資訊。'
                : settings.qrWelcomeNote || '挑選喜歡的餐點，輕鬆完成點餐。'}
            </p>
          </div>
        </section>

        {settings.storeAnnouncement && <aside className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-espresso-900 mb-3"><strong>店家公告</strong><p className="mt-1 whitespace-pre-wrap">{settings.storeAnnouncement}</p></aside>}

        <section className={styles.service} aria-label="取餐方式">
          {hideModeSwitcher ? (
            <div className="flex flex-wrap items-center justify-between gap-2 w-full rounded-2xl bg-white border border-[#e9e1d8] px-4 py-2.5">
              <div className="flex items-center gap-2 text-sm font-bold text-[#29241f]">
                {isTableQrMode ? (
                  <>
                    <MapPin size={16} className="text-[#b9462b]" />
                    <span>內用桌號：{tableNo}</span>
                  </>
                ) : (
                  <>
                    <ShoppingBag size={16} className="text-[#b9462b]" />
                    <span>外帶自取</span>
                  </>
                )}
              </div>
              <div className="flex items-center gap-3 text-xs text-[#6f655d]">
                <span className="inline-flex items-center gap-1">
                  <Clock size={14} />約 {settings.takeoutPrepMinutes} 分鐘
                </span>
                {isTableQrMode && settings.checkoutTiming && (
                  <span className="px-2 py-0.5 rounded-full bg-[#fff0e7] text-[#8f341f] font-bold">
                    {settings.checkoutTiming === 'pay_first' ? '櫃檯先結帳' : '餐後至櫃檯結帳'}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className={styles.modeGroup}>
                <button
                  type="button"
                  aria-pressed={orderType === 'takeout'}
                  className={orderType === 'takeout' ? styles.modeActive : ''}
                  onClick={() => {
                    setOrderType('takeout');
                    setTableNo('外帶自取');
                  }}
                >
                  <ShoppingBag size={17} />
                  外帶自取
                </button>
                <button
                  type="button"
                  aria-pressed={orderType === 'dine-in'}
                  className={orderType === 'dine-in' ? styles.modeActive : ''}
                  onClick={() => {
                    setOrderType('dine-in');
                    if (tableNo === '外帶自取') {
                      setTableNo(tables.find((t) => t.active)?.name || '1桌');
                    }
                  }}
                >
                  <UtensilsCrossed size={17} />
                  內用點餐
                </button>
              </div>
              <div className={styles.serviceInfo}>
                {orderType === 'takeout' ? (
                  <>
                    <Clock size={16} />約 {settings.takeoutPrepMinutes} 分鐘取餐
                  </>
                ) : (
                  <>
                    <MapPin size={16} />
                    {tableNo}
                  </>
                )}
              </div>
              {orderType === 'dine-in' && tables.some((t) => t.active) && (
                <div className={styles.tables}>
                  {tables
                    .filter((t) => t.active)
                    .map((t) => (
                      <button
                        type="button"
                        key={t.id}
                        aria-pressed={tableNo === t.name}
                        className={tableNo === t.name ? styles.tableActive : ''}
                        onClick={() => setTableNo(t.name)}
                      >
                        {t.name}
                      </button>
                    ))}
                </div>
              )}
            </>
          )}
        </section>

        {browseOnly && (
          <div
            role="status"
            className="mt-3 rounded-2xl bg-[#fff4ec] border border-[#e7b79c] px-4 py-3 flex items-start gap-2.5 text-xs text-[#7c2e1c]"
          >
            <AlertCircle size={17} className="shrink-0 mt-0.5 text-[#b9462b]" />
            <div>
              <strong className="block text-[13px]">
                {browseOnlyReason || '目前僅供瀏覽菜單，暫停線上送單'}
              </strong>
              <span className="opacity-90">您仍可點選各項餐點查看介紹與規格，待營業或開啟接單後即可下單。</span>
            </div>
          </div>
        )}

        {orderSubTab === 'orders' && ordersContent ? (
          <section className={styles.menuSection} aria-label="我的訂單">
            {ordersContent}
          </section>
        ) : (
          <section className={styles.menuSection} aria-label="餐點菜單">
            <div className={styles.sectionHeading}>
              <div>
                <span className={styles.eyebrow}>MENU</span>
                <h2>餐點菜單</h2>
              </div>
              <label className={styles.search}>
                <Search size={18} aria-hidden="true" />
                <input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    if (e.target.value) setActiveCat('all');
                  }}
                  placeholder="搜尋餐點"
                  aria-label="搜尋餐點"
                />
                {query && (
                  <button type="button" aria-label="清除搜尋" onClick={() => setQuery('')}>
                    <X size={16} />
                  </button>
                )}
              </label>
            </div>
            <nav className={styles.categories} aria-label="餐點分類">
              <button
                type="button"
                aria-pressed={activeCat === 'all'}
                className={activeCat === 'all' ? styles.catActive : ''}
                onClick={() => setActiveCat('all')}
              >
                <LayoutGrid size={16} />
                全部
              </button>
              {categories.map((cat) => (
                <button
                  type="button"
                  key={cat.id}
                  aria-pressed={activeCat === cat.id}
                  className={activeCat === cat.id ? styles.catActive : ''}
                  onClick={() => setActiveCat(cat.id)}
                >
                  {cat.name}
                </button>
              ))}
            </nav>
            {orderNotice}
            {visible.length ? (
              <div className={styles.productGrid}>
                {visible.map((p, index) => <MenuProductCard key={p.id} product={p} index={index} qty={quantities.get(p.id) || 0} browseOnly={browseOnly} onProduct={onProduct} />)}
              </div>
            ) : (
              <div className={styles.empty}>
                <Store size={26} />
                <strong>{query ? '找不到符合的餐點' : '目前沒有上架餐點'}</strong>
                <span>{query ? '試試其他關鍵字或分類。' : '請稍後再來看看。'}</span>
              </div>
            )}
          </section>
        )}
      </div>
      <div className={styles.bottomDock}>
        <div className={styles.dockInner}>
          {!browseOnly && totalQty > 0 && orderSubTab === 'menu' && (
            <button type="button" className={styles.cartButton} onClick={onCart}>
              <span>
                <b>{totalQty}</b>查看購物車
              </span>
              <strong>NT$ {totalAmount.toLocaleString()}</strong>
            </button>
          )}
          <nav className={styles.bottomNav} aria-label="顧客服務">
            <button
              type="button"
              className={orderSubTab === 'menu' ? styles.navActive : ''}
              aria-current={orderSubTab === 'menu' ? 'page' : undefined}
              onClick={() => {
                onChangeOrderSubTab?.('menu');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              <UtensilsCrossed size={20} />
              點餐
            </button>
            {onChangeOrderSubTab && (
              <button
                type="button"
                className={orderSubTab === 'orders' ? styles.navActive : ''}
                aria-current={orderSubTab === 'orders' ? 'page' : undefined}
                onClick={() => {
                  onChangeOrderSubTab('orders');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                <ReceiptText size={20} />
                <span>訂單{ordersCount > 0 ? ` (${ordersCount})` : ''}</span>
              </button>
            )}
            {settings.membershipEnabled !== false && <button type="button" onClick={onMember}>
              <UserRound size={20} />
              會員中心
            </button>}
          </nav>
        </div>
      </div>
    </main>
  );
}
