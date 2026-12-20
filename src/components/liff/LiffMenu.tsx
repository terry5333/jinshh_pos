'use client';

import React, { useMemo, useState } from 'react';
import { Clock, Gift, LayoutGrid, MapPin, Plus, Search, ShoppingBag, Store, UtensilsCrossed, UserRound, X } from 'lucide-react';
import type { Category, OrderType, Product, StoreSettings } from '@/types/pos';
import { FoodIllustration } from './FoodIllustration';
import styles from './liff.module.css';

function ProductPhoto({ product, index }: { product: Product; index: number }) {
  const [failedUrl, setFailedUrl] = useState<string>();
  return product.imageUrl && failedUrl !== product.imageUrl
    ? <img src={product.imageUrl} alt="" onError={() => setFailedUrl(product.imageUrl)} />
    : <FoodIllustration variant={index} />;
}

interface LiffMenuProps {
  storeTitle: string;
  settings: Pick<StoreSettings, 'coverImageUrl' | 'isOpen' | 'qrWelcomeNote' | 'takeoutPrepMinutes'>;
  categories: Category[];
  products: Product[];
  activeCat: string;
  setActiveCat: (id: string) => void;
  orderType: OrderType;
  setOrderType: (type: OrderType) => void;
  tableNo: string;
  setTableNo: (value: string) => void;
  tables: { id: string; name: string; active: boolean }[];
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
  const { storeTitle, settings, categories, products, activeCat, setActiveCat, orderType,
    setOrderType, tableNo, setTableNo, tables, memberPoints, quantities, totalQty,
    totalAmount, onMember, onProduct, onCart, orderNotice } = props;
  const [query, setQuery] = useState('');
  const [failedCover, setFailedCover] = useState<string>();
  const visible = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return products.filter((p) => !term || `${p.name} ${p.description || ''}`.toLocaleLowerCase().includes(term));
  }, [products, query]);
  const coverUrl = settings.coverImageUrl?.trim();
  const cover = coverUrl !== failedCover ? coverUrl : undefined;

  return (
    <main className={styles.menuPage}>
      <div className={styles.shell}>
        <header className={styles.topbar}>
          <div className={styles.brand}>
            <span className={styles.brandMark} aria-hidden="true"><UtensilsCrossed size={21} /></span>
            <div className={styles.brandText}><span>門市點餐</span><strong>{storeTitle}</strong></div>
          </div>
          <button type="button" className={styles.memberButton} onClick={onMember}>
            {memberPoints === undefined ? <UserRound size={17} /> : <Gift size={17} />}
            <span>{memberPoints === undefined ? '會員中心' : `${memberPoints.toLocaleString()} 點`}</span>
          </button>
        </header>

        <section className={`${styles.hero} ${cover ? styles.heroPhoto : ''}`}>
          {cover && <><img className={styles.cover} src={cover} alt="" onError={() => setFailedCover(cover)} /><div className={styles.coverShade} /></>}
          {!cover && <FoodIllustration className={styles.heroArt} />}
          <div className={styles.heroContent}>
            <span className={styles.status}><i className={settings.isOpen ? '' : styles.closedDot} />{settings.isOpen ? '營業中' : '目前休息中'}</span>
            <h1>今天想吃什麼？</h1>
            <p>{settings.qrWelcomeNote || '挑選喜歡的餐點，輕鬆完成點餐。'}</p>
          </div>
        </section>

        <section className={styles.service} aria-label="取餐方式">
          <div className={styles.modeGroup}>
            <button type="button" aria-pressed={orderType === 'takeout'} className={orderType === 'takeout' ? styles.modeActive : ''}
              onClick={() => { setOrderType('takeout'); setTableNo('外帶自取'); }}><ShoppingBag size={17} />外帶自取</button>
            <button type="button" aria-pressed={orderType === 'dine-in'} className={orderType === 'dine-in' ? styles.modeActive : ''}
              onClick={() => { setOrderType('dine-in'); if (tableNo === '外帶自取') setTableNo(tables.find((t) => t.active)?.name || '1桌'); }}><UtensilsCrossed size={17} />內用點餐</button>
          </div>
          <div className={styles.serviceInfo}>
            {orderType === 'takeout' ? <><Clock size={16} />約 {settings.takeoutPrepMinutes} 分鐘取餐</> : <><MapPin size={16} />{tableNo}</>}
          </div>
          {orderType === 'dine-in' && tables.some((t) => t.active) && <div className={styles.tables}>
            {tables.filter((t) => t.active).map((t) => <button type="button" key={t.id} aria-pressed={tableNo === t.name}
              className={tableNo === t.name ? styles.tableActive : ''} onClick={() => setTableNo(t.name)}>{t.name}</button>)}
          </div>}
        </section>

        <section className={styles.menuSection} aria-label="餐點菜單">
          <div className={styles.sectionHeading}>
            <div><span className={styles.eyebrow}>MENU</span><h2>餐點菜單</h2></div>
            <label className={styles.search}>
              <Search size={18} aria-hidden="true" />
              <input value={query} onChange={(e) => { setQuery(e.target.value); if (e.target.value) setActiveCat('all'); }} placeholder="搜尋餐點" aria-label="搜尋餐點" />
              {query && <button type="button" aria-label="清除搜尋" onClick={() => setQuery('')}><X size={16} /></button>}
            </label>
          </div>
          <nav className={styles.categories} aria-label="餐點分類">
            <button type="button" aria-pressed={activeCat === 'all'} className={activeCat === 'all' ? styles.catActive : ''}
              onClick={() => setActiveCat('all')}><LayoutGrid size={16} />全部</button>
            {categories.map((cat) => <button type="button" key={cat.id} aria-pressed={activeCat === cat.id}
              className={activeCat === cat.id ? styles.catActive : ''} onClick={() => setActiveCat(cat.id)}>{cat.name}</button>)}
          </nav>
          {orderNotice}
          {visible.length ? <div className={styles.productGrid}>
            {visible.map((p, index) => {
              const soldOut = p.stock <= 0;
              const qty = quantities.get(p.id) || 0;
              return <button key={p.id} type="button" disabled={soldOut} onClick={() => onProduct(p)} className={styles.product}>
                <div className={styles.productImage}>
                  <ProductPhoto product={p} index={index} />
                  {soldOut && <span className={styles.soldOut}>已售完</span>}
                  {qty > 0 && <span className={styles.selectedQty}>已選 {qty}</span>}
                </div>
                <div className={styles.productBody}>
                  <h3>{p.name}</h3>
                  {p.description && <p>{p.description}</p>}
                  <div className={styles.productBottom}>
                    <strong>NT$ {p.price.toLocaleString()}</strong>
                    {!soldOut && <span className={styles.add} aria-hidden="true"><Plus size={19} /></span>}
                  </div>
                </div>
              </button>;
            })}
          </div> : <div className={styles.empty}><Store size={26} /><strong>{query ? '找不到符合的餐點' : '目前沒有上架餐點'}</strong><span>{query ? '試試其他關鍵字或分類。' : '請稍後再來看看。'}</span></div>}
        </section>
      </div>
      <div className={styles.bottomDock}>
        <div className={styles.dockInner}>
          {totalQty > 0 && <button type="button" className={styles.cartButton} onClick={onCart}>
            <span><b>{totalQty}</b>查看購物車</span><strong>NT$ {totalAmount.toLocaleString()}</strong>
          </button>}
          <nav className={styles.bottomNav} aria-label="顧客服務">
            <button type="button" className={styles.navActive} aria-current="page" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}><UtensilsCrossed size={20} />點餐</button>
            <button type="button" onClick={onMember}><UserRound size={20} />會員中心</button>
          </nav>
        </div>
      </div>
    </main>
  );
}
