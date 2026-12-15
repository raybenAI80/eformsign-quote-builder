import type { QuoteMeta } from '../types';

/**
 * 기본 정보 탭의 필수 입력칸. PDF·PNG 저장 검사(App validation)와 편집기의 필수 표시·빈 칸 강조가 이 목록 하나를 쓴다.
 * 순서는 화면 위에서 아래 순서다(저장이 막히면 첫 빈 칸으로 초점을 옮긴다).
 */
export type RequiredField =
  | 'quoteDate'
  | 'contactInitials'
  | 'issueSequence'
  | 'projectName'
  | 'customerName'
  | 'customerManager'
  | 'contactName'
  | 'contactEmail'
  | 'contactMobile'
  | 'contactDirect';

interface RequiredRule {
  field: RequiredField;
  message: string;
  /** 비었으면 true */
  isMissing: (meta: QuoteMeta) => boolean;
}

const blank = (v: string | undefined): boolean => !v?.trim();

const RULES: readonly RequiredRule[] = [
  { field: 'quoteDate', message: '[견적 정보] 견적 일자를 입력해 주세요.', isMissing: m => !m.quoteDate },
  {
    field: 'contactInitials',
    message: '[견적 정보] 담당자 이니셜을 2자 이상 입력해 주세요.',
    isMissing: m => !m.contactInitials || m.contactInitials.trim().length < 2,
  },
  { field: 'issueSequence', message: '[견적 정보] 발행 순번을 입력해 주세요.', isMissing: m => !m.issueSequence },
  {
    field: 'projectName',
    message: '[견적 정보] 구축형 견적서의 프로젝트명을 입력해 주세요.',
    isMissing: m => m.brandingMode === 'onprem' && blank(m.projectName),
  },
  { field: 'customerName', message: '[고객사] 고객사명을 입력해 주세요.', isMissing: m => blank(m.customerName) },
  { field: 'customerManager', message: '[고객사] 고객사 담당자를 입력해 주세요.', isMissing: m => blank(m.customerManager) },
  { field: 'contactName', message: '[영업 담당자 정보] 영업 담당자 이름을 입력해 주세요.', isMissing: m => blank(m.contactName) },
  // 이메일은 로컬 파트만 입력받고 '@forcs.com' 을 붙여 저장한다. 로컬 파트가 비면 빈 칸이다.
  {
    field: 'contactEmail',
    message: '[영업 담당자 정보] 이메일을 입력해 주세요.',
    isMissing: m => blank(m.contactEmail?.replace(/@forcs\.com$/, '')),
  },
  // 휴대전화·직통 번호는 고정 앞자리('010-', '02-6188-')를 붙여 저장한다. 뒷자리가 비면 빈 칸이다.
  {
    field: 'contactMobile',
    message: '[영업 담당자 정보] 휴대전화 번호를 입력해 주세요.',
    isMissing: m => blank(m.contactMobile?.replace(/^010-/, '')),
  },
  {
    field: 'contactDirect',
    message: '[영업 담당자 정보] 직통 번호를 입력해 주세요.',
    isMissing: m => blank(m.contactDirect?.replace(/^02-6188-/, '')),
  },
];

/** 이 견적서 종류에서 필수인 칸(구축형만 프로젝트명이 필수) */
export const isRequiredField = (field: RequiredField, meta: Pick<QuoteMeta, 'brandingMode'>): boolean =>
  field !== 'projectName' || meta.brandingMode === 'onprem';

/** 비어 있는 필수 칸과 안내 문구(화면 순서) */
export const missingRequiredFields = (meta: QuoteMeta): { field: RequiredField; message: string }[] =>
  RULES.filter(r => r.isMissing(meta)).map(({ field, message }) => ({ field, message }));

/** 기본 정보 탭 입력칸의 id. 라벨 htmlFor 와 저장이 막혔을 때 초점 이동이 같이 쓴다 */
// 구축형 두 칸은 출력 검사 도구(verify-onprem 등)가 예전 id 로 찾으므로 그 id 를 그대로 쓴다
const LEGACY_FIELD_IDS: Partial<Record<keyof QuoteMeta, string>> = {
  projectName: 'onprem-project-name',
  paymentTerms: 'onprem-payment-terms',
};
export const basicFieldId = (field: keyof QuoteMeta): string => LEGACY_FIELD_IDS[field] ?? `basic-${field}`;
