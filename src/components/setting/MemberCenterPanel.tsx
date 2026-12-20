'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Award, Plus, Minus, UserPlus, ExternalLink } from 'lucide-react';
import { usePos } from '@/lib/store';
import type { Employee, Member } from '@/types/pos';

interface MemberCenterPanelProps {
  manager: Employee;
  onNotify: (msg: string) => void;
}

export function MemberCenterPanel({ manager, onNotify }: MemberCenterPanelProps) {
  const { db, updateSettings, upsertMember, adjustMemberPoints } = usePos();
  const [selectedMemberId, setSelectedMemberId] = useState<string>(
    db.members[0]?.id || ''
  );
  const [newMember, setNewMember] = useState({ phone: '', name: '' });
  const [pointsDelta, setPointsDelta] = useState(10);
  const [pointsReason, setPointsReason] = useState('門市活動贈點');

  const selectedMember: Member | undefined =
    db.members.find((m) => m.id === selectedMemberId) ?? db.members[0];

  const memberTxs = selectedMember
    ? db.pointTransactions.filter((t) => t.memberId === selectedMember.id)
    : [];

  return (
    <div className="space-y-5">
      {/* Points Rules Settings */}
      <section className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-espresso-900">會員集點與折抵規則設定</h2>
            <p className="text-xs text-espresso-500 mt-0.5">
              自動套用於前台 POS 結帳、LIFF 線上點餐與顧客會員中心
            </p>
          </div>
          <Link
            href="/liff?tab=member"
            target="_blank"
            className="min-h-[38px] px-3.5 rounded-2xl bg-[#06C755]/15 text-[#059643] text-xs font-bold inline-flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            預覽顧客端會員中心 (/liff?tab=member)
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-cream-50 p-4 border border-stone-200/70">
            <label className="block text-xs font-bold text-espresso-700 mb-1.5">
              每消費多少元累積 1 點（NT$）
            </label>
            <input
              type="number"
              min={1}
              value={db.settings.pointsEarnPerAmount}
              onChange={(e) => {
                updateSettings(
                  { pointsEarnPerAmount: Math.max(1, Number(e.target.value) || 30) },
                  manager
                );
                onNotify('已更新會員集點門檻');
              }}
              className="w-full min-h-[42px] px-3 rounded-xl bg-white border border-stone-200 text-sm font-bold tabular-nums"
            />
          </div>
          <div className="rounded-2xl bg-cream-50 p-4 border border-stone-200/70">
            <label className="block text-xs font-bold text-espresso-700 mb-1.5">
              每 1 點可折抵現金（NT$）
            </label>
            <input
              type="number"
              min={1}
              value={db.settings.pointsRedeemValue}
              onChange={(e) => {
                updateSettings(
                  { pointsRedeemValue: Math.max(1, Number(e.target.value) || 1) },
                  manager
                );
                onNotify('已更新點數折抵面額');
              }}
              className="w-full min-h-[42px] px-3 rounded-xl bg-white border border-stone-200 text-sm font-bold tabular-nums"
            />
          </div>
        </div>
      </section>

      {/* Member Directory + Selected Member Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Member List + Quick Add */}
        <div className="lg:col-span-5 space-y-4">
          <section className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-3">
            <h3 className="text-sm font-bold text-espresso-900">
              會員名單（共 {db.members.length} 位）
            </h3>
            <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
              {db.members.map((m) => {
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
              const saved = upsertMember(newMember, manager);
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
              <input
                type="tel"
                required
                value={newMember.phone}
                onChange={(e) => setNewMember((p) => ({ ...p, phone: e.target.value }))}
                placeholder="手機號碼"
                className="min-h-[42px] px-3 rounded-2xl bg-cream-50 border border-stone-200 text-xs tabular-nums"
              />
              <input
                type="text"
                required
                value={newMember.name}
                onChange={(e) => setNewMember((p) => ({ ...p, name: e.target.value }))}
                placeholder="會員姓名"
                className="min-h-[42px] px-3 rounded-2xl bg-cream-50 border border-stone-200 text-xs"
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

        {/* Right Selected Member Points Adjust & History */}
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
                  <div className="text-xs text-espresso-400">可折抵 NT${selectedMember.points * db.settings.pointsRedeemValue}</div>
                </div>
              </div>

              {/* Manual Adjust Points */}
              <div className="rounded-2xl bg-cream-50 p-4 border border-stone-200/70 space-y-3">
                <div className="text-xs font-bold text-espresso-800">手動補點 / 扣點調整</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="number"
                    min={1}
                    value={pointsDelta}
                    onChange={(e) => setPointsDelta(Math.max(1, Number(e.target.value) || 1))}
                    aria-label="點數變動數量"
                    className="min-h-[40px] px-3 rounded-xl bg-white border border-stone-200 text-xs font-bold tabular-nums"
                  />
                  <input
                    type="text"
                    value={pointsReason}
                    onChange={(e) => setPointsReason(e.target.value)}
                    placeholder="原因備註"
                    className="sm:col-span-2 min-h-[40px] px-3 rounded-xl bg-white border border-stone-200 text-xs"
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

              {/* Ledger */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-espresso-700">點數異動紀錄</h4>
                {memberTxs.length === 0 ? (
                  <p className="text-xs text-espresso-400">尚無異動紀錄</p>
                ) : (
                  <div className="divide-y divide-stone-100 max-h-[260px] overflow-y-auto">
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
