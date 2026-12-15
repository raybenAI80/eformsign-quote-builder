import { describe, it, expect } from 'vitest';
import { createDefaultMeta } from '../hooks/useQuote';
import { basicFieldId, isRequiredField, missingRequiredFields } from './requiredFields';

const filled = () => ({
  ...createDefaultMeta(),
  contactInitials: 'KD',
  issueSequence: '1',
  customerName: '(주)가상고객',
  customerManager: '홍길동',
  contactName: '김영업',
  contactEmail: 'sales@forcs.com',
  contactMobile: '010-1234-5678',
  contactDirect: '02-6188-1234',
});

describe('missingRequiredFields', () => {
  it('모두 채우면 빈 목록', () => {
    expect(missingRequiredFields(filled())).toEqual([]);
  });

  it('빈 칸을 화면 순서대로 모두 돌려준다', () => {
    const fields = missingRequiredFields({ ...filled(), customerName: ' ', contactInitials: 'K', contactDirect: '' }).map(m => m.field);
    expect(fields).toEqual(['contactInitials', 'customerName', 'contactDirect']);
  });

  it('고정 앞자리만 있는 이메일·휴대전화·직통 번호는 빈 칸이다', () => {
    const fields = missingRequiredFields({ ...filled(), contactEmail: '@forcs.com', contactMobile: '010-', contactDirect: '02-6188-' }).map(m => m.field);
    expect(fields).toEqual(['contactEmail', 'contactMobile', 'contactDirect']);
  });

  it('프로젝트명은 구축형에서만 필수', () => {
    expect(missingRequiredFields({ ...filled(), projectName: '' }).map(m => m.field)).toEqual([]);
    expect(missingRequiredFields({ ...filled(), brandingMode: 'onprem', projectName: '' }).map(m => m.field)).toEqual(['projectName']);
    expect(isRequiredField('projectName', { brandingMode: 'default' })).toBe(false);
    expect(isRequiredField('projectName', { brandingMode: 'onprem' })).toBe(true);
    expect(isRequiredField('customerName', { brandingMode: 'default' })).toBe(true);
  });

  it('안내 문구는 저장 검사 문구 그대로', () => {
    expect(missingRequiredFields({ ...filled(), customerName: '' })[0].message).toBe('[고객사] 고객사명을 입력해 주세요.');
    expect(basicFieldId('customerName')).toBe('basic-customerName');
    expect(basicFieldId('projectName')).toBe('onprem-project-name');
  });
});
