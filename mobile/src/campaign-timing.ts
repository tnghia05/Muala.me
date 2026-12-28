export type FlashState = 'ACTIVE' | 'UPCOMING' | 'ENDED';

interface CampaignTiming {
  status?: string;
  startsAt?: string;
  endsAt?: string;
}

interface SlotTiming {
  state: FlashState;
  countdownTargetAt?: string;
}

function timestamp(value?: string) {
  return value ? Date.parse(value) : NaN;
}

export function campaignTime(serverTime: string | undefined, fetchedAt: number, localNow: number) {
  const server = timestamp(serverTime);
  return Number.isFinite(server) && fetchedAt > 0 ? server + Math.max(0, localNow - fetchedAt) : localNow;
}

export function campaignState(campaign: CampaignTiming, now: number): FlashState {
  if (campaign.status === 'ENDED' || timestamp(campaign.endsAt) <= now) return 'ENDED';
  if ((campaign.status && campaign.status !== 'LIVE') || timestamp(campaign.startsAt) > now) return 'UPCOMING';
  return 'ACTIVE';
}

export function flashState(slot: SlotTiming, state: FlashState, now: number): FlashState {
  if (state !== 'ACTIVE') return state;
  return slot.state === 'ACTIVE' && timestamp(slot.countdownTargetAt) <= now ? 'ENDED' : slot.state;
}

export function campaignRefreshMs(campaign: CampaignTiming, slots: SlotTiming[], now: number) {
  const bounds = [campaign.startsAt, campaign.endsAt, ...slots.map((slot) => slot.countdownTargetAt)]
    .map(timestamp).filter((date) => date > now);
  return Math.max(1_000, Math.min(30_000, ...bounds.map((date) => date - now + 100)));
}

export function countdown(target: string | undefined, now: number, maxUntil?: string) {
  const boundary = timestamp(target);
  if (!Number.isFinite(boundary)) return undefined;
  const limit = timestamp(maxUntil);
  const remaining = Math.min(boundary, Number.isFinite(limit) ? limit : boundary) - now;
  if (remaining <= 0) return undefined;
  const minutes = Math.floor(remaining / 60_000);
  if (!minutes) return 'Dưới 1 phút';
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? hours + ' giờ ' + String(minutes % 60).padStart(2, '0') + ' phút' : minutes + ' phút';
}
