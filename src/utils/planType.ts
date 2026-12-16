// Plan type (충전형 / 구독형 / 구축형) detection for reference-note guidance.
// Judged from item.category ONLY. category is set by the quick-add presets and has no input
// field in the UI, so users cannot break the judgement by editing item names.
import type { QuoteItem } from '../types';
import { ONPREM_CATEGORY } from '../constants';
import { toEditableReferenceNote } from './referenceNotes';

export type PlanType = 'prepaid' | 'subscription' | 'onprem' | 'mixed' | 'none';
/** 한 가지로 정해진 요금제 유형 (혼합·없음 제외) */
export type SinglePlanType = Exclude<PlanType, 'mixed' | 'none'>;

type CategoryItem = Pick<QuoteItem, 'category'> & { item?: unknown };

export const PREPAID_CATEGORY = '문서 충전';
export const SUBSCRIPTION_CATEGORY = '구독형';
export { ONPREM_CATEGORY };

const CATEGORY_TO_PLAN: ReadonlyArray<readonly [string, SinglePlanType]> = [
  [PREPAID_CATEGORY, 'prepaid'],
  [SUBSCRIPTION_CATEGORY, 'subscription'],
  [ONPREM_CATEGORY, 'onprem'],
];

/** 품목에 들어 있는 요금제 유형(순서: 충전형·구독형·구축형). 판정에 쓰는 category 가 없으면 빈 배열 */
export const presentPlanTypes = (items: ReadonlyArray<CategoryItem> | undefined): SinglePlanType[] => {
  const found = new Set<SinglePlanType>();
  for (const item of items ?? []) {
    const category = String(item?.category ?? '').trim();
    const hit = CATEGORY_TO_PLAN.find(([c]) => c === category);
    if (hit) found.add(hit[1]);
  }
  return CATEGORY_TO_PLAN.map(([, t]) => t).filter(t => found.has(t));
};

/** 요금제 판정에 쓰는 품목인가 (경고 「이대로 둠」 키 계산용) */
export const isPlanCategory = (category: unknown): boolean =>
  CATEGORY_TO_PLAN.some(([c]) => c === String(category ?? '').trim());

/**
 * Decide the plan type of a quote from its items.
 * Enterprise / Public / 추가 문서 ('문서 생성') and every other category contribute nothing.
 * 두 가지 이상이 섞이면 'mixed'. The preview renders every item row, so every item is considered here too.
 */
export const detectPlanType = (items: ReadonlyArray<CategoryItem> | undefined): PlanType => {
  const types = presentPlanTypes(items);
  if (types.length === 0) return 'none';
  if (types.length > 1) return 'mixed';
  return types[0];
};

/** 구축형 품목을 뺀 품목(SaaS 견적서에 남은 구축형 품목은 요금제 판정에 쓰지 않는다) */
export const saasPlanItems = <T extends CategoryItem>(items: ReadonlyArray<T> | undefined): T[] =>
  (items ?? []).filter(i => String(i?.category ?? '').trim() !== ONPREM_CATEGORY);

/**
 * 참고사항 안내에 쓰는 요금제 유형. 구축형인지는 견적서 종류(brandingMode)가 정하고(출력도 그것으로 정해진다),
 * SaaS 견적서 안의 충전형·구독형은 품목으로 정한다. 구축형 견적서는 품목이 없어도 'onprem' 이다
 * (2026-12-15: 품목 없는 구축형 견적에 SaaS 문구가 남아도 경고가 없었다).
 */
export const notePlanType = (
  items: ReadonlyArray<CategoryItem> | undefined,
  brandingMode: string | undefined
): PlanType => (brandingMode === 'onprem' ? 'onprem' : detectPlanType(saasPlanItems(items)));

export interface MismatchedNote {
  /** 0-based index in referenceNotes */
  index: number;
  /** editable text (placeholder spelling unified) */
  text: string;
  /** 이 문장이 속한 요금제 이름(예: '구독형', 'SaaS') */
  belongs: string;
}

// 다른 유형에만 맞는 문장. 문장마다 앞에서부터 처음 맞는 규칙의 이름을 붙인다.
const PREPAID_ONLY_RE = /계약기간|문서 사용기한|문서 소진 시/;
const SUBSCRIPTION_ONLY_RE = /청구일|이월되지 않|초과 이용 문서/;
// 충전형·구독형(SaaS) 공통 문장 — 구축형 견적에서는 맞지 않는다
const SAAS_ONLY_RE = /클라우드 서비스 업데이트|www\.eformsign\.com 이용약관|전자계약 서비스 eformsign 도입|Trial 기간/;
// 구축형 전용 문장 — 충전형·구독형 견적에서는 맞지 않는다
const ONPREM_ONLY_RE = /On-premise|End-User|유지보수|\{프로젝트명\}/;

const MISMATCH_RULES: Record<SinglePlanType, ReadonlyArray<readonly [RegExp, string]>> = {
  prepaid: [
    [SUBSCRIPTION_ONLY_RE, '구독형'],
    [ONPREM_ONLY_RE, '구축형'],
  ],
  subscription: [
    [PREPAID_ONLY_RE, '충전형'],
    [ONPREM_ONLY_RE, '구축형'],
  ],
  onprem: [
    [PREPAID_ONLY_RE, '충전형'],
    [SUBSCRIPTION_ONLY_RE, '구독형'],
    [SAAS_ONLY_RE, 'SaaS'],
  ],
};

/**
 * Notes that contradict the detected plan type. 'mixed' and 'none' never flag anything:
 * the app does not guess in those cases.
 */
export const findMismatchedNotes = (notes: ReadonlyArray<string> | undefined, planType: PlanType): MismatchedNote[] => {
  if (planType === 'mixed' || planType === 'none') return [];
  const rules = MISMATCH_RULES[planType];
  const found: MismatchedNote[] = [];
  (notes ?? []).forEach((note, index) => {
    const text = toEditableReferenceNote(String(note ?? ''));
    const hit = rules.find(([re]) => re.test(text));
    if (hit) found.push({ index, text, belongs: hit[1] });
  });
  return found;
};

export const PLAN_TYPE_LABEL: Record<Exclude<PlanType, 'none'>, string> = {
  prepaid: '충전형',
  subscription: '구독형',
  onprem: '구축형',
  mixed: '여러 유형',
};

/** 경고 문구에 쓰는 「다른 유형」 이름. 걸린 문장들이 속한 유형을 중복 없이 이어 쓴다(예: '충전형·SaaS'). */
export const mismatchBelongsLabel = (mismatches: ReadonlyArray<Pick<MismatchedNote, 'belongs'>>): string =>
  [...new Set(mismatches.map(m => m.belongs))].join('·');

/**
 * 구독형 품목의 등급(Business / Personal). 품목에 등급을 나타내는 편집 불가 필드가 없어서(둘 다 category '구독형')
 * 품목명에 'Business' / 'Personal' 이 들어 있는지로 본다(overageNotice.ts 의 Business 판별과 같은 방식).
 * 이름이 둘 다 아닌 구독형 품목(사용자가 이름을 고친 경우)은 other 로 센다.
 */
export interface SubscriptionTiers {
  business: boolean;
  personal: boolean;
  other: boolean;
}

export const detectSubscriptionTiers = (items: ReadonlyArray<CategoryItem> | undefined): SubscriptionTiers => {
  const tiers: SubscriptionTiers = { business: false, personal: false, other: false };
  for (const it of items ?? []) {
    if (String(it?.category ?? '').trim() !== SUBSCRIPTION_CATEGORY) continue;
    const name = String(it?.item ?? '');
    if (name.includes('Business')) tiers.business = true;
    else if (name.includes('Personal')) tiers.personal = true;
    else tiers.other = true;
  }
  return tiers;
};

/** 참고사항을 Personal 수치로 보일지: 구독형이 Personal 뿐일 때만. Business·이름을 고친 구독형이 하나라도 있으면 저장 문구(Business) 그대로 */
export const isPersonalOnlySubscription = (items: ReadonlyArray<CategoryItem> | undefined): boolean => {
  const t = detectSubscriptionTiers(items);
  return t.personal && !t.business && !t.other;
};

/**
 * 참고사항 렌더 변환 방식(구독형 문구의 Business 수치를 어떻게 보일지).
 * - personal: 구독형이 Personal 뿐 → Personal 수치로
 * - both: Business 와 Personal 이 함께 있음 → 두 수치를 나란히
 * - default: 그 밖(Business 뿐, 이름을 고친 구독형 포함, 구독형 없음) → 저장 문구 그대로(Business)
 */
export type NoteTierMode = 'default' | 'personal' | 'both';

export const referenceNoteTierMode = (items: ReadonlyArray<CategoryItem> | undefined): NoteTierMode => {
  const t = detectSubscriptionTiers(items);
  if (t.business && t.personal) return 'both';
  if (t.personal && !t.business && !t.other) return 'personal';
  return 'default';
};

/** 편집기 배지 문구. 구독형은 등급(Business / Personal)까지 보인다. 품목이 없으면 빈 문자열 */
export const planBadgeLabel = (items: ReadonlyArray<CategoryItem> | undefined): string => {
  const parts = presentPlanTypes(items).map(type => {
    if (type !== 'subscription') return PLAN_TYPE_LABEL[type];
    const t = detectSubscriptionTiers(items);
    const tierParts = [t.business ? 'Business' : '', t.personal ? 'Personal' : ''].filter(Boolean);
    return tierParts.length ? `구독형 ${tierParts.join(' + ')}` : '구독형';
  });
  return parts.join(' + ');
};

/** 마지막 글자에 받침이 있으면 true (한글이 아니면 false) */
const hasFinalConsonant = (word: string): boolean => {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code <= 11171 && code % 28 !== 0;
};

/**
 * 혼합 안내 문구의 유형 이름. 「충전형과 구독형」, 셋 이상이면 「충전형, 구독형, 구축형」.
 * 등급(Business/Personal)은 넣지 않는다(배지에서 보인다).
 */
export const mixedPlanLabel = (items: ReadonlyArray<CategoryItem> | undefined): string => {
  const labels = presentPlanTypes(items).map(type => PLAN_TYPE_LABEL[type]);
  if (labels.length === 2) {
    const [a, b] = labels;
    return `${a}${hasFinalConsonant(a) ? '과' : '와'} ${b}`;
  }
  return labels.join(', ');
};
