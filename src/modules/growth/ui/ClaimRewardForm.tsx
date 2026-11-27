'use client';
// Khu chọn skill để nhận thưởng giới thiệu (FR-GRW-01). Nghiệp vụ nằm ở `claimReferralSkillAction`;
// component này chỉ gửi `rewardId` + `skillId` và dịch mã lỗi bằng chữ nhận qua prop.
import { useActionState } from 'react';
import { Check, Gift } from 'lucide-react';
import { Price } from '@/shared/ui/primitives';
import { claimReferralSkillAction } from '../actions';

export type RewardSkillOption = { skillId: string; title: string; price: string };

export type ClaimRewardLabels = {
  /** `referral.rewardPick` */
  pick: string;
  /** `referral.rewardClaim` */
  claim: string;
  /** `referral.claimOk` */
  ok: string;
  /** `referral.err_*` đã dịch sẵn, tra theo mã lỗi của DomainError */
  errors: Record<string, string>;
};

export function ClaimRewardForm({
  rewardId,
  options,
  labels,
}: {
  rewardId: string;
  options: RewardSkillOption[];
  labels: ClaimRewardLabels;
}) {
  const [state, action, pending] = useActionState(claimReferralSkillAction, undefined);

  if (state?.ok) {
    return (
      <p className="mt-4 flex items-center gap-2 rounded-lg border border-ok/35 bg-ok/10 p-3 text-sm text-ok" role="status">
        <Check size={15} className="shrink-0" />
        {labels.ok}
      </p>
    );
  }

  return (
    <form action={action} className="mt-4">
      <input type="hidden" name="rewardId" value={rewardId} />
      <fieldset className="min-w-0">
        <legend className="text-xs font-semibold uppercase tracking-wider text-mute">{labels.pick}</legend>
        <div className="mt-2.5 grid max-h-72 gap-2 overflow-y-auto pr-0.5">
          {options.map((o) => (
            <label
              key={o.skillId}
              className="flex min-w-0 cursor-pointer items-center gap-3 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2.5 text-sm transition-colors hover:border-cyan/35 has-[:checked]:border-cyan/50 has-[:checked]:bg-cyan/[0.07]"
            >
              <input type="radio" name="skillId" value={o.skillId} required className="h-4 w-4 shrink-0 accent-cyan" />
              <span className="min-w-0 flex-1 break-words font-medium leading-snug">{o.title}</span>
              <Price value={o.price} />
            </label>
          ))}
        </div>
      </fieldset>

      {state?.error && (
        <p className="mt-3 rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm text-danger" role="alert">
          {labels.errors[state.error] ?? state.error}
        </p>
      )}

      <button className="btn btn-primary mt-4 w-full sm:w-auto" disabled={pending || options.length === 0}>
        <Gift size={15} />
        {labels.claim}
      </button>
    </form>
  );
}
