'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Award,
  Plus,
  Minus,
  UserPlus,
  ExternalLink,
  Ticket,
  Trash2,
  Send,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';
import { usePos } from '@/lib/store';
import { normalizeMemberPhone } from '@/lib/memberPhone';
import { NumericInput } from '@/components/common/VirtualNumericKeypad';
import type {
  Employee,
  Member,
  VoucherConditionType,
  VoucherRewardType,
} from '@/types/pos';

interface MemberCenterPanelProps {
  manager: Employee;
  onNotify: (msg: string) => void;
}

export function MemberCenterPanel({ manager, onNotify }: MemberCenterPanelProps) {
  const {
    db,
    activeStoreId,
    updateSettings,
    upsertVoucherTemplate,
    deleteVoucherTemplate,
    issueVoucherToMembers,
    revokeMemberVoucher,
    upsertMember,
    adjustMemberPoints,
  } = usePos();

  const [selectedMemberId, setSelectedMemberId] = useState<string>(
    db.members[0]?.id || ''
  );
  const [newMember, setNewMember] = useState({ phone: '', name: '' });
  const [memberSearch, setMemberSearch] = useState('');
  const [editingVoucherId, setEditingVoucherId] = useState<string>();
  const [pointsDelta, setPointsDelta] = useState(10);
  const [pointsReason, setPointsReason] = useState('門市活動贈點');

  const [rulesDraft, setRulesDraft] = useState(db.settings.pointsRulesText || '');
  useEffect(() => {
    setRulesDraft(db.settings.pointsRulesText || '');
  }, [db.settings.pointsRulesText]);

  // Voucher Template Form
  const [voucherForm, setVoucherForm] = useState<{
    title: string;
    subtitle: string;
    codePrefix: string;
    conditionType: VoucherConditionType;
    minSpend: number;
    conditionNote: string;
    rewardType: VoucherRewardType;
    rewardValue: number;
    freeProductId: string;
    validDays: number;
    autoGrantOnRegister: boolean;
  }>({
    title: '',
    subtitle: '',
    codePrefix: 'VIP',
    conditionType: 'unconditional',
    minSpend: 200,
    conditionNote: '',
    rewardType: 'fixed_discount',
    rewardValue: 30,
    freeProductId: '',
    validDays: 30,
    autoGrantOnRegister: false,
  });

  const selectedMember: Member | undefined =
    db.members.find((m) => m.id === selectedMemberId) ?? db.members[0];
  const filteredMembers = db.members.filter((m) => {
    const query = memberSearch.trim().toLowerCase();
    return !query || m.name.toLowerCase().includes(query) || normalizeMemberPhone(m.phone).includes(normalizeMemberPhone(query));
  });

  const memberTxs = selectedMember
    ? db.pointTransactions.filter((t) => t.memberId === selectedMember.id)
    : [];

  const voucherTemplates = db.settings.voucherTemplates ?? [];

  const generateDefaultRulesText = () => {
    const earn = db.settings.pointsEarnPerAmount || 30;
    const redeemVal = db.settings.pointsRedeemValue || 1;
    const minSpend = db.settings.minRedeemOrderTotal || 0;
    const minText =
      minSpend > 0
        ? `• 點數折抵／兌換商品時，單筆消費金額需達新台幣 ${minSpend} 元方可使用。\n`
        : '• 點數折抵／兌換無單筆最低消費門檻限制。\n';
    const generated =
      `一、點數累計規則\n` +
      `a. 消費累點：會員單筆消費每滿新台幣 ${earn} 元即可累積 1 點，未滿 ${earn} 元之部分不列入累計。\n` +
      `b. 主動出示：結帳時請主動出示會員條碼或報手機號碼以利點數累計。\n\n` +
      `二、點數使用與兌換\n` +
      `c. 折抵面額：每 1 點可折抵消費金額新台幣 ${redeemVal} 元。\n` +
      minText +
      `d. 點數有效期限：點數有效期為 180 天，逾期未使用之點數將自動失效。`;
    setRulesDraft(generated);
    updateSettings({ pointsRulesText: generated }, manager);
    onNotify('已依目前設定自動產生並儲存點數規則說明');
  };

  const handleCreateVoucher = (e: React.FormEvent) => {
    e.preventDefault();
    if (!voucherForm.title.trim()) {
      onNotify('請輸入優惠券名稱');
      return;
    }
    if (voucherForm.rewardType === 'free_item' && !voucherForm.freeProductId) {
      onNotify('請選擇指定贈菜'); return;
    }
    if (voucherForm.rewardType !== 'free_item' && (voucherForm.rewardValue <= 0 || (voucherForm.rewardType === 'percent_discount' && voucherForm.rewardValue > 100))) {
      onNotify('請輸入有效的折抵金額或折扣百分比'); return;
    }
    const autoSub =
      voucherForm.subtitle.trim() ||
      (voucherForm.rewardType === 'fixed_discount'
        ? `結帳現折 NT$${voucherForm.rewardValue}`
        : voucherForm.rewardType === 'percent_discount'
        ? `整單享 ${Math.max(1, 100 - voucherForm.rewardValue) / 10} 折優惠`
        : '出示兌換指定贈品');

    upsertVoucherTemplate(
      {
        id: editingVoucherId,
        title: voucherForm.title,
        subtitle: autoSub,
        codePrefix: voucherForm.codePrefix || 'VIP',
        conditionType: voucherForm.conditionType,
        minSpend: voucherForm.conditionType === 'conditional' ? voucherForm.minSpend : 0,
        conditionNote:
          voucherForm.conditionType === 'conditional'
            ? voucherForm.conditionNote.trim() || undefined
            : undefined,
        rewardType: voucherForm.rewardType,
        rewardValue: voucherForm.rewardType === 'free_item' ? 0 : voucherForm.rewardValue,
        freeProductId: voucherForm.rewardType === 'free_item' ? voucherForm.freeProductId : undefined,
        validDays: voucherForm.validDays,
        autoGrantOnRegister: voucherForm.autoGrantOnRegister,
        active: true,
      },
      manager
    );
    setVoucherForm((prev) => ({
      ...prev,
      title: '',
      subtitle: '',
      conditionNote: '',
    }));
    onNotify(editingVoucherId ? '已更新優惠券範本' : `已建立${voucherForm.conditionType === 'conditional' ? '條件式' : '非條件式'}優惠券`);
    setEditingVoucherId(undefined);
  };

  return (
    <div className="space-y-5">
      {/* 1. Points Rules Settings */}
      <section className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-espresso-900">會員集點與折抵規則設定</h2>
            <p className="text-xs text-espresso-500 mt-0.5">
              自動套用於前台 POS 結帳、LIFF 線上點餐與顧客會員中心
            </p>
          </div>
          <Link
            href={activeStoreId ? `/${activeStoreId}/liff?tab=member` : '/liff?tab=member'}
            target="_blank"
            className="min-h-[38px] px-3.5 rounded-2xl bg-[#06C755]/15 text-[#059643] text-xs font-bold inline-flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            預覽顧客端會員中心
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-cream-50 p-4 border border-stone-200/70">
            <NumericInput
              label="每消費多少元累積 1 點（NT$）"
              value={db.settings.pointsEarnPerAmount}
              onChangeValue={(v) => {
                updateSettings(
                  { pointsEarnPerAmount: Math.max(1, Number(v) || 30) },
                  manager
                );
                onNotify('已更新會員集點門檻');
              }}
              prefix="NT$"
              maxLength={4}
            />
          </div>
          <div className="rounded-2xl bg-cream-50 p-4 border border-stone-200/70">
            <NumericInput
              label="每 1 點可折抵現金（NT$）"
              value={db.settings.pointsRedeemValue}
              onChangeValue={(v) => {
                updateSettings(
                  { pointsRedeemValue: Math.max(1, Number(v) || 1) },
                  manager
                );
                onNotify('已更新點數折抵面額');
              }}
              prefix="NT$"
              maxLength={3}
            />
          </div>
          <div className="rounded-2xl bg-cream-50 p-4 border border-stone-200/70">
            <NumericInput
              label="點數兌換低消門檻（0 = 不限）"
              value={db.settings.minRedeemOrderTotal ?? 0}
              onChangeValue={(v) => {
                updateSettings(
                  { minRedeemOrderTotal: Math.max(0, Number(v) || 0) },
                  manager
                );
                onNotify('已更新點數兌換最低消費門檻');
              }}
              prefix="NT$"
              maxLength={4}
            />
          </div>
        </div>

        <div className="rounded-2xl bg-cream-50 p-4 border border-stone-200/70 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-espresso-800">
              顧客會員中心顯示之「點數規則條款」
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={generateDefaultRulesText}
                className="min-h-[34px] px-3 rounded-xl bg-amberwarm-100 text-amberwarm-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                依數值自動產生條款
              </button>
              <button
                type="button"
                onClick={() => {
                  updateSettings({ pointsRulesText: rulesDraft }, manager);
                  onNotify('已儲存會員點數規則條款');
                }}
                className="min-h-[34px] px-3.5 rounded-xl bg-espresso-900 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                儲存規則文字
              </button>
            </div>
          </div>
          <textarea
            rows={5}
            value={rulesDraft}
            onChange={(e) => setRulesDraft(e.target.value)}
            placeholder="輸入或點擊「依數值自動產生條款」建立顧客端顯示的點數規則說明..."
            className="w-full p-3 rounded-2xl bg-white border border-stone-200 text-xs leading-relaxed text-espresso-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-amberwarm-600"
          />
        </div>
      </section>

      {/* 2. Conditional & Unconditional Vouchers Builder */}
      <section className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-5">
        <div>
          <h2 className="text-base font-bold text-espresso-900 flex items-center gap-2">
            <Ticket className="w-5 h-5 text-amberwarm-600" />
            門市優惠券管理（支援條件式 &amp; 非條件式）
          </h2>
          <p className="text-xs text-espresso-500 mt-0.5">
            可建立「無條件直接折抵（非條件式）」或「滿額／指定規則才可使用（條件式）」優惠券，並立即發送給單一會員、全部會員或設為新會員開卡禮。
          </p>
        </div>

        <form
          id="voucher-template-form"
          onSubmit={handleCreateVoucher}
          className="rounded-2xl bg-cream-50 border border-stone-200/80 p-4 space-y-4"
        >
          {/* Condition Type Toggle */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-espresso-700 mr-1">優惠券類型：</span>
            <button
              type="button"
              onClick={() =>
                setVoucherForm((p) => ({ ...p, conditionType: 'unconditional' }))
              }
              className={`min-h-[38px] px-4 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                voucherForm.conditionType === 'unconditional'
                  ? 'bg-espresso-900 text-white shadow-xs'
                  : 'bg-white border border-stone-200 text-espresso-700'
              }`}
            >
              非條件式優惠券（無門檻直接用）
            </button>
            <button
              type="button"
              onClick={() =>
                setVoucherForm((p) => ({ ...p, conditionType: 'conditional' }))
              }
              className={`min-h-[38px] px-4 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                voucherForm.conditionType === 'conditional'
                  ? 'bg-amberwarm-600 text-white shadow-xs'
                  : 'bg-white border border-stone-200 text-espresso-700'
              }`}
            >
              條件式優惠券（需達低消／條件）
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-espresso-700 mb-1.5">
                優惠券名稱
              </label>
              <input
                type="text"
                required
                value={voucherForm.title}
                onChange={(e) => setVoucherForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="例如：滿 250 折 30 / 開卡贈品券"
                className="w-full min-h-[46px] px-3.5 rounded-2xl bg-white border border-stone-200 text-xs font-semibold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-espresso-700 mb-1.5">
                優惠內容類型
              </label>
              <select
                value={voucherForm.rewardType}
                onChange={(e) =>
                  setVoucherForm((p) => ({
                    ...p,
                    rewardType: e.target.value as VoucherRewardType,
                  }))
                }
                className="w-full min-h-[46px] px-3 rounded-2xl bg-white border border-stone-200 text-xs font-bold"
              >
                <option value="fixed_discount">現金折抵 (NT$)</option>
                <option value="percent_discount">整單折扣 (% off)</option>
                <option value="free_item">免費贈品／兌換券</option>
              </select>
            </div>

            {voucherForm.rewardType !== 'free_item' ? (
              <NumericInput
                label={
                  voucherForm.rewardType === 'fixed_discount'
                    ? '折抵金額 (NT$)'
                    : '折扣 % 數（填 10 = 打9折）'
                }
                value={voucherForm.rewardValue}
                onChangeValue={(v) =>
                  setVoucherForm((p) => ({ ...p, rewardValue: Math.max(0, Number(v) || 0) }))
                }
                prefix={voucherForm.rewardType === 'fixed_discount' ? 'NT$' : undefined}
                suffix={voucherForm.rewardType === 'percent_discount' ? '% off' : undefined}
                maxLength={4}
              />
            ) : (
              <div>
                <label className="block text-xs font-semibold text-espresso-700 mb-1.5">指定贈菜</label>
                <select required value={voucherForm.freeProductId} onChange={(e) => setVoucherForm((p) => ({ ...p, freeProductId: e.target.value }))} className="w-full min-h-[46px] rounded-2xl border bg-white px-3 text-sm">
                  <option value="">選擇商品</option>
                  {db.products.filter((p) => p.available).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <label className="block text-xs font-semibold text-espresso-700 my-1.5">贈品說明</label>
                <input
                  type="text"
                  value={voucherForm.subtitle}
                  onChange={(e) => setVoucherForm((p) => ({ ...p, subtitle: e.target.value }))}
                  placeholder="例如：免費兌換小菜乙份"
                  className="w-full min-h-[46px] px-3.5 rounded-2xl bg-white border border-stone-200 text-xs"
                />
              </div>
            )}

            <NumericInput
              label="有效天數"
              value={voucherForm.validDays}
              onChangeValue={(v) =>
                setVoucherForm((p) => ({ ...p, validDays: Math.max(1, Number(v) || 30) }))
              }
              suffix="天"
              maxLength={3}
            />
          </div>

          {voucherForm.conditionType === 'conditional' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <NumericInput
                label="條件式：單筆最低消費門檻（NT$，0 = 僅限制其他文字條件）"
                value={voucherForm.minSpend}
                onChangeValue={(v) =>
                  setVoucherForm((p) => ({ ...p, minSpend: Math.max(0, Number(v) || 0) }))
                }
                prefix="滿 NT$"
                maxLength={5}
              />
              <div>
                <label className="block text-xs font-semibold text-espresso-700 mb-1.5">
                  使用條件補充說明（選填）
                </label>
                <input
                  type="text"
                  value={voucherForm.conditionNote}
                  onChange={(e) =>
                    setVoucherForm((p) => ({ ...p, conditionNote: e.target.value }))
                  }
                  placeholder="例如：限內用消費適用、不與其他優惠併用"
                  className="w-full min-h-[46px] px-3.5 rounded-2xl bg-white border border-stone-200 text-xs"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold text-espresso-700 mb-1.5">
                券號前綴（英文/數字）
              </label>
              <input
                type="text"
                value={voucherForm.codePrefix}
                onChange={(e) =>
                  setVoucherForm((p) => ({
                    ...p,
                    codePrefix: e.target.value.toUpperCase().slice(0, 8),
                  }))
                }
                placeholder="例如：VIP"
                className="w-full min-h-[44px] px-3.5 rounded-2xl bg-white border border-stone-200 text-xs font-mono font-bold"
              />
            </div>

            <label className="min-h-[44px] px-3.5 rounded-2xl bg-white border border-stone-200 flex items-center gap-2 text-xs font-semibold text-espresso-800 cursor-pointer">
              <input
                type="checkbox"
                checked={voucherForm.autoGrantOnRegister}
                onChange={(e) =>
                  setVoucherForm((p) => ({ ...p, autoGrantOnRegister: e.target.checked }))
                }
                className="w-4 h-4 accent-amberwarm-600"
              />
              新會員註冊 LINE 自動贈送
            </label>

            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-2xl bg-espresso-900 hover:bg-espresso-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {editingVoucherId ? '儲存優惠券範本' : '建立優惠券範本'}
            </button>
            {editingVoucherId && <button type="button" className="rounded-xl border px-4 py-2 text-sm" onClick={() => { setEditingVoucherId(undefined); setVoucherForm((p) => ({ ...p, title: '', subtitle: '', conditionNote: '', freeProductId: '' })); }}>取消編輯</button>}
          </div>
        </form>

        {/* Existing Voucher Templates */}
        {voucherTemplates.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 p-6 text-center text-xs text-espresso-500">
            尚未建立任何優惠券範本，請使用上方表單新增條件式或非條件式優惠券。
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {voucherTemplates.map((tpl) => {
              const isConditional = tpl.conditionType === 'conditional';
              return (
                <div
                  key={tpl.id}
                  className="rounded-2xl border border-stone-200 p-4 bg-white space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                            isConditional
                              ? 'bg-amberwarm-100 text-amberwarm-700'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {isConditional
                            ? tpl.minSpend > 0
                              ? `條件式 · 滿 NT$${tpl.minSpend}`
                              : '條件式'
                            : '非條件式 · 無門檻'}
                        </span>
                        {tpl.autoGrantOnRegister && (
                          <span className="px-2 py-0.5 rounded-full bg-espresso-900 text-amber-300 text-[10px] font-bold">
                            開卡禮自動送
                          </span>
                        )}
                      </div>
                      <div className="flex gap-1"><button type="button" className="rounded-lg border px-2 py-1 text-xs font-bold" onClick={() => {
                        setEditingVoucherId(tpl.id);
                        setVoucherForm({ title: tpl.title, subtitle: tpl.subtitle, codePrefix: tpl.codePrefix, conditionType: tpl.conditionType,
                          minSpend: tpl.minSpend, conditionNote: tpl.conditionNote ?? '', rewardType: tpl.rewardType,
                          rewardValue: tpl.rewardValue, freeProductId: tpl.freeProductId ?? '', validDays: tpl.validDays, autoGrantOnRegister: Boolean(tpl.autoGrantOnRegister) });
                        document.getElementById('voucher-template-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}>編輯</button><button
                        type="button"
                        onClick={() => {
                          deleteVoucherTemplate(tpl.id, manager);
                          onNotify(`已刪除優惠券「${tpl.title}」`);
                        }}
                        aria-label={`刪除 ${tpl.title}`}
                        className="p-1.5 rounded-lg text-espresso-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button></div>
                    </div>

                    <div className="text-sm font-extrabold text-espresso-900">{tpl.title}</div>
                    <div className="text-xs text-espresso-600">{tpl.subtitle}</div>
                    {tpl.conditionNote && (
                      <div className="text-[11px] text-amberwarm-700">
                        使用條件：{tpl.conditionNote}
                      </div>
                    )}
                    <div className="text-[11px] text-espresso-400 font-mono tabular-nums">
                      前綴 {tpl.codePrefix} · 效期 {tpl.validDays} 天
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2 border-t border-stone-100">
                    <button
                      type="button"
                      disabled={!selectedMember}
                      onClick={() => {
                        if (!selectedMember) return;
                        issueVoucherToMembers(tpl.id, [selectedMember.id], manager);
                        onNotify(`已發送「${tpl.title}」給 ${selectedMember.name}`);
                      }}
                      className="flex-1 min-h-[38px] px-3 rounded-xl bg-cream-100 hover:bg-cream-200 disabled:opacity-45 text-espresso-900 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      發給 {selectedMember ? selectedMember.name : '選取會員'}
                    </button>
                    <button
                      type="button"
                      disabled={db.members.length === 0}
                      onClick={() => {
                        const cnt = issueVoucherToMembers(tpl.id, 'all', manager);
                        onNotify(`已批次發送「${tpl.title}」給全體 ${cnt} 位會員`);
                      }}
                      className="flex-1 min-h-[38px] px-3 rounded-xl bg-espresso-900 hover:bg-espresso-700 disabled:opacity-45 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      發給全部會員 ({db.members.length})
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Member Directory + Selected Member Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Member List + Quick Add */}
        <div className="lg:col-span-5 space-y-4">
          <section className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-3">
            <h3 className="text-sm font-bold text-espresso-900">
              會員名單（共 {db.members.length} 位）
            </h3>
            <input type="search" value={memberSearch} onChange={(e) => setMemberSearch(e.target.value)} placeholder="搜尋姓名或手機"
              aria-label="搜尋會員姓名或手機" className="w-full min-h-[44px] rounded-2xl bg-cream-50 border border-stone-200 px-4 text-sm" />
            <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
              {filteredMembers.length === 0 && <p className="py-5 text-center text-sm text-espresso-500">{memberSearch ? '找不到符合的會員' : '尚無會員，請先建立會員資料'}</p>}
              {filteredMembers.map((m) => {
                const active = selectedMember?.id === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedMemberId(m.id)}
                    className={`w-full text-left p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-2 cursor-pointer ${
                      active
                        ? 'bg-espresso-900 border-espresso-900 text-white'
                        : 'bg-cream-50 border-stone-200/70 text-espresso-900 hover:bg-cream-100'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-bold">{m.name}</div>
                      <div
                        className={`text-xs tabular-nums ${
                          active ? 'text-cream-300' : 'text-espresso-500'
                        }`}
                      >
                        {m.phone} · 累積消費 NT${m.totalSpent.toLocaleString()}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-xl text-xs font-extrabold tabular-nums ${
                        active
                          ? 'bg-amberwarm-500 text-white'
                          : 'bg-amberwarm-100 text-amberwarm-700'
                      }`}
                    >
                      {m.points} 點
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newMember.phone.trim()) return;
              const phone = normalizeMemberPhone(newMember.phone);
              if (!/^09\d{8}$/.test(phone)) { onNotify('請輸入 09 開頭的 10 碼手機號碼'); return; }
              const existing = db.members.find((member) => normalizeMemberPhone(member.phone) === phone);
              if (existing) {
                setSelectedMemberId(existing.id); setMemberSearch(phone);
                onNotify('此手機號碼已建立會員資料');
                return;
              }
              const saved = upsertMember({ ...newMember, phone }, manager);
              setSelectedMemberId(saved.id);
              setNewMember({ phone: '', name: '' });
              onNotify(`已建立會員「${saved.name}」`);
            }}
            className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-3"
          >
            <h3 className="text-sm font-bold text-espresso-900 flex items-center gap-1.5">
              <UserPlus className="w-4 h-4 text-amberwarm-600" />
              手動建立新會員
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <NumericInput
                value={newMember.phone}
                onChangeValue={(v) => setNewMember((p) => ({ ...p, phone: v }))}
                placeholder="手機號碼"
                maxLength={10}
              />
              <input
                type="text"
                required
                value={newMember.name}
                onChange={(e) => setNewMember((p) => ({ ...p, name: e.target.value }))}
                placeholder="會員姓名"
                className="min-h-[46px] px-3 rounded-2xl bg-cream-50 border border-stone-200 text-xs"
              />
            </div>
            <button
              type="submit"
              className="w-full min-h-[42px] rounded-2xl bg-espresso-900 text-white text-xs font-bold hover:bg-espresso-700 cursor-pointer"
            >
              加入會員資料庫
            </button>
          </form>
        </div>

        {/* Right Selected Member Points Adjust, Vouchers & History */}
        <div className="lg:col-span-7 rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-4">
          {selectedMember ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-stone-200">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-amberwarm-100 text-amberwarm-700 flex items-center justify-center">
                    <Award className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-espresso-900">
                      {selectedMember.name}（{selectedMember.phone}）
                    </h3>
                    <p className="text-xs text-espresso-500">
                      LINE ID：{selectedMember.lineUserId || '尚未綁定'}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-2xl font-extrabold text-amberwarm-700 tabular-nums">
                    {selectedMember.points} 點
                  </div>
                  <div className="text-xs text-espresso-400">
                    可折抵 NT${selectedMember.points * db.settings.pointsRedeemValue}
                  </div>
                </div>
              </div>

              {/* Manual Adjust Points */}
              <div className="rounded-2xl bg-cream-50 p-4 border border-stone-200/70 space-y-3">
                <div className="text-xs font-bold text-espresso-800">手動補點 / 扣點調整</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <NumericInput
                    value={pointsDelta}
                    onChangeValue={(v) => setPointsDelta(Math.max(1, Number(v) || 1))}
                    title="點數變動數量"
                    maxLength={5}
                  />
                  <input
                    type="text"
                    value={pointsReason}
                    onChange={(e) => setPointsReason(e.target.value)}
                    placeholder="原因備註"
                    className="sm:col-span-2 min-h-[46px] px-3 rounded-2xl bg-white border border-stone-200 text-xs"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      adjustMemberPoints(selectedMember.id, pointsDelta, pointsReason, manager);
                      onNotify(`已幫 ${selectedMember.name} 增加 ${pointsDelta} 點`);
                    }}
                    className="flex-1 min-h-[40px] rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    贈送 +{pointsDelta} 點
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      adjustMemberPoints(selectedMember.id, -pointsDelta, pointsReason, manager);
                      onNotify(`已扣除 ${selectedMember.name} ${pointsDelta} 點`);
                    }}
                    className="flex-1 min-h-[40px] rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                    扣除 -{pointsDelta} 點
                  </button>
                </div>
              </div>

              {/* Member Vouchers List */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-espresso-700">
                  持有優惠券（{selectedMember.vouchers?.length ?? 0}）
                </h4>
                {(selectedMember.vouchers?.length ?? 0) === 0 ? (
                  <p className="text-xs text-espresso-400">此會員尚未持有任何優惠券</p>
                ) : (
                  <div className="space-y-1.5 max-h-[180px] overflow-y-auto">
                    {selectedMember.vouchers?.map((v) => (
                      <div
                        key={v.id}
                        className="p-2.5 rounded-xl bg-cream-50 border border-stone-200 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-espresso-900 flex items-center gap-1.5">
                            <span>{v.title}</span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                v.conditionType === 'conditional'
                                  ? 'bg-amberwarm-100 text-amberwarm-700'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {v.conditionType === 'conditional'
                                ? v.minSpend
                                  ? `滿$${v.minSpend}`
                                  : '條件式'
                                : '無條件'}
                            </span>
                          </div>
                          <div className="text-[11px] text-espresso-500 font-mono truncate">
                            {v.code} ·{' '}
                            {v.status === 'available'
                              ? '可使用'
                              : v.status === 'used'
                              ? '已使用'
                              : '已過期'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            revokeMemberVoucher(selectedMember.id, v.id, manager);
                            onNotify(`已回收「${v.title}」`);
                          }}
                          aria-label="回收優惠券"
                          className="p-1.5 rounded-lg text-espresso-400 hover:text-red-600 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Ledger */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-espresso-700">點數異動紀錄</h4>
                {memberTxs.length === 0 ? (
                  <p className="text-xs text-espresso-400">尚無異動紀錄</p>
                ) : (
                  <div className="divide-y divide-stone-100 max-h-[220px] overflow-y-auto">
                    {memberTxs.map((tx) => (
                      <div key={tx.id} className="py-2.5 flex justify-between text-xs">
                        <div>
                          <div className="font-semibold text-espresso-900">{tx.reason}</div>
                          <div className="text-[11px] text-espresso-400 tabular-nums">
                            {new Date(tx.createdAt).toLocaleString('zh-TW')}
                          </div>
                        </div>
                        <div className="text-right tabular-nums">
                          <div
                            className={`font-extrabold ${
                              tx.delta >= 0 ? 'text-emerald-700' : 'text-red-600'
                            }`}
                          >
                            {tx.delta >= 0 ? `+${tx.delta}` : tx.delta}
                          </div>
                          <div className="text-[10px] text-espresso-400">餘額 {tx.balanceAfter}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <p className="text-sm text-espresso-500">請選擇或建立一位會員</p>
          )}
        </div>
      </div>
    </div>
  );
}
