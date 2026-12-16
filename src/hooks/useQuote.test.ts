import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { writeCustomNotes } from '../utils/referenceNoteSets';
import { calculateQuote, buildQuoteNo, formatSequence, createDefaultMeta, buildResetMeta, getLocalToday, normalizeRestoredMeta, useQuote, parseLocalDate, addDaysLocal, addMonthsLocal, addValidityEndLocal, normalizeItems, quoteCalcOptions, onpremMetaDefaults } from './useQuote';
import { QuoteItem } from '../types';
import { isOnpremLayoutRow } from '../utils/onpremQuote';
import {
    DEFAULT_REFERENCE_NOTES,
    DEFAULT_CATEGORY_LABELS,
    ONPREM_REFERENCE_NOTES,
    SUBSCRIPTION_REFERENCE_NOTES,
    DATA_KEY,
    ONPREM_LEGACY_MAINTENANCE_NOTE,
    ONPREM_MAINTENANCE_NOTE,
    ONPREM_DEFAULT_FREE_MAINTENANCE_MONTHS,
    ONPREM_DEFAULT_MAINTENANCE_RATE,
    ONPREM_DEFAULT_PAYMENT_TERMS,
    mergeCategoryLabels,
} from '../constants';

describe('formatSequence', () => {
    it('숫자만 남기고 제거', () => {
        expect(formatSequence('01')).toBe('01');
        expect(formatSequence('abc123')).toBe('123');
        expect(formatSequence('12-34-56')).toBe('123456');
    });

    it('최대 6자리까지만 허용', () => {
        expect(formatSequence('1234567890')).toBe('123456');
    });

    it('빈 문자열 처리', () => {
        expect(formatSequence('')).toBe('');
    });

    it('null/undefined 처리', () => {
        expect(formatSequence(null)).toBe('');
        expect(formatSequence(undefined)).toBe('');
    });
});

describe('buildQuoteNo', () => {
    it('정상적인 견적번호 생성', () => {
        const result = buildQuoteNo('KM', '2024-01-15', '01');
        expect(result).toBe('FORCS-EFS-KM-2024011501');
    });

    it('이니셜이 비어있으면 AA로 대체', () => {
        const result = buildQuoteNo('', '2024-01-15', '01');
        expect(result).toBe('FORCS-EFS-AA-2024011501');
    });

    it('이니셜을 대문자로 변환', () => {
        const result = buildQuoteNo('km', '2024-01-15', '01');
        expect(result).toBe('FORCS-EFS-KM-2024011501');
    });

    it('날짜 형식에서 하이픈 제거', () => {
        const result = buildQuoteNo('AB', '2024-12-31', '99');
        expect(result).toBe('FORCS-EFS-AB-2024123199');
    });
});

describe('calculateQuote', () => {
    const sampleItems: QuoteItem[] = [
        {
            id: '1',
            section: 'SaaS',
            category: '문서',
            item: '이폼사인 Enterprise 2,000건',
            unitLabel: '건',
            qty: 2000,
            unitPrice: 500,
            discountPct: 0,
            notes: '',
        },
        {
            id: '2',
            section: 'Service',
            category: '프리미엄 서비스',
            item: '문서 세팅',
            unitLabel: '건',
            qty: 3,
            unitPrice: 100000,
            discountPct: 100, // 무료
            notes: '',
        },
    ];

    it('정상적인 합계 계산', () => {
        const result = calculateQuote(sampleItems, 10);

        // 첫 번째 항목: 2000 * 500 = 1,000,000
        // 두 번째 항목: 3 * 100000 * (1 - 100/100) = 0
        expect(result.msrpSum).toBe(1300000); // 1,000,000 + 300,000
        expect(result.offerSum).toBe(1000000); // 1,000,000 + 0
        expect(result.vat).toBe(100000); // 1,000,000 * 10%
        expect(result.grand).toBe(1100000); // 1,000,000 + 100,000
    });

    it('할인율 적용', () => {
        const itemsWithDiscount: QuoteItem[] = [
            {
                id: '1',
                section: 'SaaS',
                category: '문서',
                item: '테스트',
                unitLabel: '건',
                qty: 100,
                unitPrice: 1000,
                discountPct: 30,
                notes: '',
            },
        ];

        const result = calculateQuote(itemsWithDiscount, 10);

        expect(result.msrpSum).toBe(100000); // 100 * 1000
        expect(result.offerSum).toBe(70000); // 100,000 * 0.7
        expect(result.totalDiscountPct).toBeCloseTo(30, 5);
    });

    it('빈 항목 배열 처리', () => {
        const result = calculateQuote([], 10);

        expect(result.msrpSum).toBe(0);
        expect(result.offerSum).toBe(0);
        expect(result.vat).toBe(0);
        expect(result.grand).toBe(0);
    });

    it('VAT 계산 (0%)', () => {
        const items: QuoteItem[] = [
            {
                id: '1',
                section: 'SaaS',
                category: '문서',
                item: '테스트',
                unitLabel: '건',
                qty: 1,
                unitPrice: 100000,
                discountPct: 0,
                notes: '',
            },
        ];

        const result = calculateQuote(items, 0);

        expect(result.vat).toBe(0);
        expect(result.grand).toBe(100000);
    });

    describe('지원사업용(subsidy) 모드', () => {
        const subsidyItems: QuoteItem[] = [
            {
                id: '1',
                section: 'SaaS',
                category: '문서',
                item: '테스트',
                unitLabel: '건',
                qty: 10,
                unitPrice: 100000,
                discountPct: 50, // 지원사업용에서는 무시되어야 함
                notes: '',
            },
        ];

        it('지원율 70% - 시나리오 B', () => {
            const result = calculateQuote(subsidyItems, 10, { sector: 'subsidy', subsidyRate: 70 });
            expect(result.msrpSum).toBe(1000000);
            expect(result.offerSum).toBe(1000000); // 행별 할인 무시
            expect(result.vat).toBe(100000); // 정가 × 10%
            expect(result.subsidyAmount).toBe(700000); // 정가 × 70%
            expect(result.grand).toBe(400000); // 1,000,000 + 100,000 - 700,000
            expect(result.isSubsidy).toBe(true);
            expect(result.subsidyRate).toBe(70);
        });

        it('지원율 0% - 엣지 케이스', () => {
            const result = calculateQuote(subsidyItems, 10, { sector: 'subsidy', subsidyRate: 0 });
            expect(result.subsidyAmount).toBe(0);
            expect(result.grand).toBe(1100000); // 1,000,000 + 100,000
        });

        it('지원율 100% - 엣지 케이스', () => {
            const result = calculateQuote(subsidyItems, 10, { sector: 'subsidy', subsidyRate: 100 });
            expect(result.subsidyAmount).toBe(1000000);
            expect(result.grand).toBe(100000); // VAT만 남음
        });

        it('지원율 clamp (음수 → 0)', () => {
            const result = calculateQuote(subsidyItems, 10, { sector: 'subsidy', subsidyRate: -10 });
            expect(result.subsidyRate).toBe(0);
        });

        it('지원율 clamp (100 초과 → 100)', () => {
            const result = calculateQuote(subsidyItems, 10, { sector: 'subsidy', subsidyRate: 150 });
            expect(result.subsidyRate).toBe(100);
        });

        it('일반 모드는 옵션 전달해도 기존 동작 유지 (회귀)', () => {
            const result = calculateQuote(subsidyItems, 10, { sector: 'general', subsidyRate: 70 });
            expect(result.isSubsidy).toBe(false);
            expect(result.subsidyAmount).toBe(0);
            expect(result.offerSum).toBe(500000); // 할인 50% 적용
            expect(result.vat).toBe(50000); // 공급가액 × 10%
            expect(result.grand).toBe(550000);
        });
    });

    describe('끝전 절사', () => {
        // 단일 항목으로 합계를 정확히 만들기 위한 헬퍼
        const itemsWithUnitPrice = (unitPrice: number): QuoteItem[] => [
            {
                id: '1',
                section: 'SaaS',
                category: '문서',
                item: '테스트',
                unitLabel: '건',
                qty: 1,
                unitPrice,
                discountPct: 0,
                notes: '',
            },
        ];

        // 공급가액 75,000,273 → 부가세 7,500,027 → 합계 82,500,300 (지저분한 끝전)
        const messyItems = itemsWithUnitPrice(75000273);

        it('단위 0(기본) - 기존 계산과 완전히 동일 (회귀)', () => {
            const base = calculateQuote(messyItems, 10);
            const withOption = calculateQuote(messyItems, 10, { roundingUnit: 0 });

            expect(base.offerSum).toBe(75000273);
            expect(base.vat).toBe(7500027);
            expect(base.grand).toBe(82500300);
            expect(base.roundingCut).toBe(0);
            expect(base.roundingUnit).toBe(0);

            expect(withOption.offerSum).toBe(base.offerSum);
            expect(withOption.vat).toBe(base.vat);
            expect(withOption.grand).toBe(base.grand);
            expect(withOption.roundingCut).toBe(0);
            expect(withOption.roundingUnit).toBe(0);
        });

        it('백만원 단위 - 82,500,300 → 82,000,000 (실제 영업 시나리오)', () => {
            const result = calculateQuote(messyItems, 10, { roundingUnit: 1000000 });

            expect(result.grand).toBe(82000000);
            expect(result.roundingCut).toBe(500300); // 82,500,300 - 82,000,000
            expect(result.roundingUnit).toBe(1000000);
            // 공급가액·부가세는 절사 전 금액 그대로 (역산하지 않음)
            expect(result.offerSum).toBe(75000273);
            expect(result.vat).toBe(7500027);
            expect(result.offerSum + result.vat - result.roundingCut).toBe(result.grand);
            expect(result.supplyPriceSum).toBe(result.offerSum);
            expect(result.vatSum).toBe(result.vat);
            // 정가합계는 절사 전 기준 유지
            expect(result.msrpSum).toBe(75000273);
        });

        it('만원 단위 - 1,358,024 → 1,350,000', () => {
            // 공급가액 1,234,567 → 부가세 123,457 → 합계 1,358,024
            const result = calculateQuote(itemsWithUnitPrice(1234567), 10, { roundingUnit: 10000 });

            expect(result.grand).toBe(1350000);
            expect(result.roundingCut).toBe(8024);
            expect(result.offerSum).toBe(1234567); // 절사 전 그대로
            expect(result.vat).toBe(123457);
            expect(result.offerSum + result.vat - result.roundingCut).toBe(result.grand);
        });

        it('십만원 단위 - 1,358,024 → 1,300,000', () => {
            const result = calculateQuote(itemsWithUnitPrice(1234567), 10, { roundingUnit: 100000 });

            expect(result.grand).toBe(1300000);
            expect(result.roundingCut).toBe(58024);
            expect(result.offerSum).toBe(1234567); // 절사 전 그대로
            expect(result.vat).toBe(123457);
            expect(result.offerSum + result.vat - result.roundingCut).toBe(result.grand);
        });

        it('합계 < 절사 단위 - 미적용 (견적이 0원이 되는 것 방지)', () => {
            // 공급가액 100,000 → 부가세 10,000 → 합계 110,000
            const result = calculateQuote(itemsWithUnitPrice(100000), 10, { roundingUnit: 1000000 });

            expect(result.grand).toBe(110000);
            expect(result.offerSum).toBe(100000);
            expect(result.vat).toBe(10000);
            expect(result.roundingCut).toBe(0);
            expect(result.roundingUnit).toBe(0);
        });

        it('이미 딱 떨어지는 합계 - 절사액 0, 합계 그대로', () => {
            // 공급가액 1,000,000 → 부가세 100,000 → 합계 1,100,000
            const result = calculateQuote(itemsWithUnitPrice(1000000), 10, { roundingUnit: 100000 });

            expect(result.grand).toBe(1100000);
            expect(result.roundingCut).toBe(0);
            expect(result.offerSum).toBe(1000000);
            expect(result.vat).toBe(100000);
            expect(result.offerSum + result.vat - result.roundingCut).toBe(result.grand);
        });

        it('지원사업용 모드 - 절사 단위를 설정해도 미적용', () => {
            const subsidyItems: QuoteItem[] = [
                {
                    id: '1',
                    section: 'SaaS',
                    category: '문서',
                    item: '테스트',
                    unitLabel: '건',
                    qty: 10,
                    unitPrice: 100000,
                    discountPct: 0,
                    notes: '',
                },
            ];

            const result = calculateQuote(subsidyItems, 10, {
                sector: 'subsidy',
                subsidyRate: 65,
                roundingUnit: 100000,
            });

            // 정가 1,000,000 + 부가세 100,000 - 지원금 650,000 = 450,000
            // 절사가 적용됐다면 400,000이 되었을 것
            expect(result.grand).toBe(450000);
            expect(result.roundingCut).toBe(0);
            expect(result.roundingUnit).toBe(0);
            expect(result.isSubsidy).toBe(true);
        });

        it('할인 금액은 절사 전 기준 유지 - 절사분이 할인으로 중복 표기되지 않음', () => {
            // 할인이 전혀 없는 견적: 절사를 켜도 할인 금액은 0이어야 한다
            const noDiscount = calculateQuote(messyItems, 10, { roundingUnit: 1000000 });
            expect(noDiscount.discountAmount).toBe(0);
            expect(noDiscount.totalDiscountPct).toBe(0);
            expect(noDiscount.roundingCut).toBe(500300);

            // 할인이 있는 견적: 할인 금액은 절사와 무관하게 동일해야 한다
            const discounted: QuoteItem[] = [
                {
                    id: '1',
                    section: 'SaaS',
                    category: '문서',
                    item: '테스트',
                    unitLabel: '건',
                    qty: 1,
                    unitPrice: 2000000,
                    discountPct: 30,
                    notes: '',
                },
            ];
            const off = calculateQuote(discounted, 10, { roundingUnit: 0 });
            const on = calculateQuote(discounted, 10, { roundingUnit: 1000000 });
            expect(off.discountAmount).toBe(600000); // 2,000,000 × 30%
            expect(on.discountAmount).toBe(600000); // 절사를 켜도 동일
            expect(on.roundingCut).toBeGreaterThan(0);
        });

        it('정부·공공(public) 모드에서도 적용', () => {
            const result = calculateQuote(messyItems, 10, { sector: 'public', roundingUnit: 1000000 });

            expect(result.grand).toBe(82000000);
            expect(result.roundingCut).toBe(500300);
            expect(result.offerSum + result.vat - result.roundingCut).toBe(result.grand);
        });

        it('세로 합산 항등식 - 공급가액 + 부가세 - 절사액 = 합계 (모든 단위)', () => {
            // 견적서 요약란이 위에서 아래로 그대로 더해져야 한다.
            for (const unit of [0, 10000, 100000, 1000000]) {
                for (const price of [75000273, 1234567, 2000000, 100000]) {
                    const r = calculateQuote(itemsWithUnitPrice(price), 10, { roundingUnit: unit });

                    // 세로 합산
                    expect(r.offerSum + r.vat - r.roundingCut).toBe(r.grand);
                    // 부가세는 표시되는 공급가액 기준으로 그대로 성립
                    expect(r.vat).toBe(Math.round(r.offerSum * 0.1));
                    // 정가합계 - 할인 금액 = 공급가액
                    expect(r.msrpSum - r.discountAmount).toBe(r.offerSum);
                }
            }
        });
    });

    describe('요약 할인율 - 크레딧 행 제외', () => {
        // 실례: Enterprise 문서 4,000건, 정가 3,200,000 → 제안가 2,000,000 (37.5%, 화면 표기 38%)
        const enterprise: QuoteItem = {
            id: 'ent',
            section: 'SaaS',
            category: '문서',
            item: '이폼사인 Enterprise 4,000건',
            unitLabel: '건',
            qty: 4000,
            unitPrice: 800,
            discountPct: 37.5,
            offerUnitPrice: 500,
            notes: '',
        };
        const credit = (amount: number): QuoteItem => ({
            id: `credit-${amount}`,
            section: 'Credit',
            category: '추가 옵션',
            item: '유료 옵션 활용 가능',
            unitLabel: '-',
            qty: 1,
            unitPrice: amount,
            discountPct: 0,
            notes: '',
        });

        it('크레딧 0원 / 10,000원 / 100,000원 모두 품목 줄 할인율(38%)과 같다', () => {
            for (const amount of [0, 10000, 100000]) {
                const r = calculateQuote([enterprise, credit(amount)], 10);
                expect(r.totalDiscountPct).toBeCloseTo(37.5, 5);
                expect(Math.round(r.totalDiscountPct)).toBe(38);
                // 금액은 크레딧을 포함한 그대로
                expect(r.discountAmount).toBe(1200000);
                expect(r.msrpSum).toBe(3200000 + amount);
                expect(r.offerSum).toBe(2000000 + amount);
            }
        });

        it('크레딧 행만 있으면 할인율 0', () => {
            const r = calculateQuote([credit(100000)], 10);
            expect(r.totalDiscountPct).toBe(0);
            expect(r.msrpSum).toBe(100000);
        });

        it('0% 할인 일반 상품 행은 분모에 남는다', () => {
            const setup: QuoteItem = {
                id: 'svc',
                section: 'Service',
                category: '프리미엄 서비스',
                item: '문서 세팅',
                unitLabel: '건',
                qty: 1,
                unitPrice: 800000,
                discountPct: 0,
                notes: '',
            };
            const r = calculateQuote([enterprise, setup, credit(100000)], 10);
            // 정가 3,200,000 + 800,000 = 4,000,000, 제안가 2,000,000 + 800,000 = 2,800,000 → 30%
            expect(r.totalDiscountPct).toBeCloseTo(30, 5);
            expect(r.discountAmount).toBe(1200000);
        });

        it('지원사업용은 크레딧이 있어도 지원율 그대로', () => {
            const r = calculateQuote([enterprise, credit(100000)], 10, { sector: 'subsidy', subsidyRate: 70 });
            expect(r.totalDiscountPct).toBe(70);
        });
    });
});

describe('createDefaultMeta', () => {
    it('기본 메타 데이터 생성', () => {
        const meta = createDefaultMeta();

        expect(meta.supplier).toBe('㈜포시에스');
        expect(meta.vatRate).toBe(10);
        expect(meta.validityDays).toBe(30);
        expect(meta.brandingMode).toBe('default');
        expect(meta.sealMode).toBe('hidden');
        expect(meta.quoteDate).toMatch(/^\d{4}-\d{2}-\d{2}$/); // YYYY-MM-DD 형식
    });

    it('참고사항 기본값 포함', () => {
        const meta = createDefaultMeta();

        expect(meta.referenceNotes.length).toBeGreaterThan(0);
        expect(meta.referenceNotes[0]).toContain('eformsign');
    });

    it('참고사항 기본값은 constants 의 충전형 세트 하나만 쓴다 (첫 실행 초기값)', () => {
        expect(createDefaultMeta().referenceNotes).toEqual([...DEFAULT_REFERENCE_NOTES]);
    });

    it('저장된 meta 에 참고사항이 비어 있으면 같은 충전형 세트로 채운다', () => {
        const restored = normalizeRestoredMeta({ ...createDefaultMeta(), referenceNotes: [] });
        expect(restored.referenceNotes).toEqual([...DEFAULT_REFERENCE_NOTES]);
    });
});

describe('getLocalToday', () => {
    it('로컬 날짜 기준 YYYY-MM-DD (UTC 변환 없음)', () => {
        expect(getLocalToday(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05');
        expect(getLocalToday(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
    });
});

describe('buildResetMeta (새 견적서 초기화)', () => {
    const prev = {
        ...createDefaultMeta(),
        quoteDate: '2020-01-01',
        quoteNo: 'FORCS-EFS-KJH-20200101-03',
        issueSequence: '03',
        customerName: '고객사A',
        customerManager: '홍길동',
        customerEmail: 'a@customer.com',
        customerContact: '010-1111-2222',
        contactInitials: 'KJH',
        contactName: '김영업',
        contactTitle: '매니저',
        contactDirect: '02-6188-1234',
        contactMobile: '010-1234-5678',
        contactEmail: 'sales@forcs.com',
        salesManager: '레거시담당',
        salesEmail: 'legacy@forcs.com',
        salesContact: '02-000-0000',
    };

    it('직인 설정(표시 방식·이미지·크기·위치)은 회사 설정이라 유지된다', () => {
        const next = buildResetMeta({ ...prev, sealMode: 'stamped', sealImage: 'data:image/png;base64,AAAA', sealSize: 64, sealOffsetX: -6, sealOffsetY: 4 });
        expect(next.sealMode).toBe('stamped');
        expect(next.sealImage).toBe('data:image/png;base64,AAAA');
        expect(next.sealSize).toBe(64);
        expect(next.sealOffsetX).toBe(-6);
        expect(next.sealOffsetY).toBe(4);
    });

    it('견적서 종류·할인율 열·첨부 링크·구축형 유지보수 설정은 유지된다', () => {
        const next = buildResetMeta({
            ...prev,
            brandingMode: 'onprem',
            showDiscount: false,
            roundingUnit: 100000,
            bizNoLink: 'https://example.com/biz',
            bankAccountLink: 'https://example.com/bank',
            maintenanceRate: 20,
            freeMaintenanceMonths: 24,
        });
        expect(next.brandingMode).toBe('onprem');
        expect(next.showDiscount).toBe(false);
        expect(next.bizNoLink).toBe('https://example.com/biz');
        expect(next.bankAccountLink).toBe('https://example.com/bank');
        expect(next.maintenanceRate).toBe(20);
        expect(next.freeMaintenanceMonths).toBe(24);
    });

    it('끝전 절사 단위는 고객 구분과 함께 기본값으로 돌아간다(지원사업용에서 무시되던 절사가 초기화 뒤 적용되지 않게)', () => {
        const before = { ...prev, sector: 'subsidy' as const, subsidyRate: 50, roundingUnit: 10000 };
        const items: QuoteItem[] = [{ id: 'a', section: 'SaaS', category: '구독형', item: 'a', unitLabel: '', qty: 1, unitPrice: 1234567, discountPct: 0, notes: '' }];
        const next = buildResetMeta(before);
        expect(next.roundingUnit).toBe(createDefaultMeta().roundingUnit ?? 0);
        expect(calculateQuote(items, 10, quoteCalcOptions(before)).roundingCut).toBe(0);
        expect(calculateQuote(items, 10, quoteCalcOptions(next)).roundingCut).toBe(0);
    });

    it('견적 내용 설정(고객 구분·지원율·대금지불조건)은 기본값으로 돌아간다', () => {
        const next = buildResetMeta({ ...prev, sector: 'subsidy', subsidyRate: 70, paymentTerms: '현금 결제' });
        expect(next.sector).toBe('general');
        expect(next.subsidyRate).toBe(0);
        expect(next.paymentTerms).toBe(ONPREM_DEFAULT_PAYMENT_TERMS);
    });

    it('참고사항은 유지한 견적서 종류의 기본 문구로 돌아간다', () => {
        expect(buildResetMeta({ ...prev, brandingMode: 'onprem', referenceNotes: ['고친 문구'] }).referenceNotes).toEqual([...ONPREM_REFERENCE_NOTES]);
        expect(buildResetMeta({ ...prev, brandingMode: 'public', referenceNotes: ['고친 문구'] }).referenceNotes).toEqual([...DEFAULT_REFERENCE_NOTES]);
        // 훅은 사용자가 저장한 기본값을 쓰도록 notesFor 를 넘긴다
        const custom = buildResetMeta({ ...prev, brandingMode: 'onprem' }, type => [`${type} 기본값`]);
        expect(custom.referenceNotes).toEqual(['onprem 기본값']);
    });

    it('견적일자는 오늘(로컬)로 바뀐다', () => {
        expect(buildResetMeta(prev).quoteDate).toBe(getLocalToday());
    });

    it('담당자 이니셜과 영업 담당자 정보는 유지된다', () => {
        const next = buildResetMeta(prev);
        expect(next.contactInitials).toBe('KJH');
        expect(next.contactName).toBe('김영업');
        expect(next.contactTitle).toBe('매니저');
        expect(next.contactDirect).toBe('02-6188-1234');
        expect(next.contactMobile).toBe('010-1234-5678');
        expect(next.contactEmail).toBe('sales@forcs.com');
        expect(next.salesManager).toBe('레거시담당');
        expect(next.salesEmail).toBe('legacy@forcs.com');
        expect(next.salesContact).toBe('02-000-0000');
    });

    it('고객사 정보와 견적번호 순번은 초기화된다', () => {
        const next = buildResetMeta(prev);
        expect(next.customerName).toBe('');
        expect(next.customerManager).toBe('');
        expect(next.customerEmail).toBe('');
        expect(next.customerContact).toBe('');
        expect(next.quoteNo).toBe('');
        expect(next.issueSequence).toBe('');
    });
});

describe('normalizeRestoredMeta (앱 로드 시 복원)', () => {
    it('복원 시 quoteDate 는 오늘, 고객사 정보는 비우고 담당자 정보는 유지한다', () => {
        const stored = {
            ...createDefaultMeta(),
            quoteDate: '2020-01-01',
            customerName: '고객사A',
            customerManager: '홍길동',
            customerEmail: 'a@customer.com',
            customerContact: '010-1111-2222',
            contactInitials: 'KJH',
            contactName: '김영업',
            contactEmail: 'sales@forcs.com',
        };
        const restored = normalizeRestoredMeta(stored);
        expect(restored.quoteDate).toBe(getLocalToday());
        expect(restored.customerName).toBe('');
        expect(restored.customerManager).toBe('');
        expect(restored.customerEmail).toBe('');
        expect(restored.customerContact).toBe('');
        expect(restored.contactInitials).toBe('KJH');
        expect(restored.contactName).toBe('김영업');
        expect(restored.contactEmail).toBe('sales@forcs.com');
        expect(restored.supplier).toBe('㈜포시에스');
    });
});

describe('local date helpers', () => {
    it('parseLocalDate parses YYYY-MM-DD as local midnight', () => {
        const d = parseLocalDate('2026-01-31');
        expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 0, 31, 0]);
    });

    it('addDaysLocal crosses month boundary in local time', () => {
        expect(addDaysLocal('2026-01-31', 1)).toBe('2026-02-01');
        expect(addDaysLocal('2026-01-31', 14)).toBe('2026-02-14');
        expect(addDaysLocal('2026-12-31', 1)).toBe('2027-01-01');
    });

    it('addMonthsLocal clamps to month end', () => {
        expect(addMonthsLocal('2026-01-31', 1)).toBe('2026-02-28');
        expect(addMonthsLocal('2028-01-31', 1)).toBe('2028-02-29');
        expect(addMonthsLocal('2026-03-15', 2)).toBe('2026-05-15');
    });

    it('addValidityEndLocal includes the quote date itself in the period', () => {
        expect(addValidityEndLocal('2026-10-01', 1)).toBe('2026-10-31');
        expect(addValidityEndLocal('2026-03-15', 2)).toBe('2026-05-14');
        expect(addValidityEndLocal('2026-01-31', 1)).toBe('2026-02-28');
        expect(addValidityEndLocal('2026-01-29', 1)).toBe('2026-02-28');
        expect(addValidityEndLocal('2026-01-28', 1)).toBe('2026-02-27');
        expect(addValidityEndLocal('2028-01-30', 1)).toBe('2028-02-29');
        expect(addValidityEndLocal('2026-12-01', 1)).toBe('2026-12-31');
        expect(addValidityEndLocal('2026-12-15', 1)).toBe('2027-01-14');
        expect(addValidityEndLocal('2026-10-01', 12)).toBe('2027-09-30');
    });

    it('getLocalToday uses local date just after local midnight (not UTC)', () => {
        // 00:30 local on 2026-02-01 — in KST this is still 2026-01-31 in UTC
        const justAfterMidnight = new Date(2026, 1, 1, 0, 30);
        expect(getLocalToday(justAfterMidnight)).toBe('2026-02-01');
    });

    it('falls back to today for empty input', () => {
        expect(addDaysLocal('', 0)).toBe(getLocalToday());
    });
});

describe('normalizeRestoredMeta 참조사항 자리표시자 구제', () => {
    it('고객사명이 굳어 저장된 첫 문구는 고객사명을 비우기 전에 자리표시자로 복원한다', () => {
        const stored = {
            ...createDefaultMeta(),
            customerName: '디이에프',
            referenceNotes: ['본 견적은 『디이에프의 전자계약 플랫폼 eformsign 도입』에 한하여 적용되는 견적입니다. (수정)', '계약기간'],
        };
        const restored = normalizeRestoredMeta(stored);
        expect(restored.customerName).toBe('');
        expect(restored.referenceNotes[0]).toBe('본 견적은 『{고객사명}의 전자계약 플랫폼 eformsign 도입』에 한하여 적용되는 견적입니다. (수정)');
        expect(restored.referenceNotes[1]).toBe('계약기간');
    });
});

describe('깨진 단가 문자열 정리', () => {
    const base = { id: 'a', section: 'Service', category: '컨설팅', item: '교육', unitLabel: '회', qty: 2, unitPrice: 0, discountPct: 0 } as QuoteItem;

    it('복원 경로(normalizeItems)가 "2,00000" 을 숫자 200000 으로 바꾼다', () => {
        const [fixed] = normalizeItems([{ ...base, unitPrice: '2,00000' }]);
        expect(fixed.unitPrice).toBe(200000);
    });

    it('글자 단가는 그대로 둔다', () => {
        const [kept] = normalizeItems([{ ...base, unitPrice: '별도 협의' }]);
        expect(kept.unitPrice).toBe('별도 협의');
    });

    it('calculateQuote 는 깨진 문자열 단가도 올바르게 계산한다', () => {
        const calc = calculateQuote([{ ...base, unitPrice: '2,00000' }], 10);
        expect(calc.rows[0].unitPrice).toBe(200000);
        expect(calc.rows[0].msrp).toBe(400000);
    });
});

describe('저장된 구분값 DR 이전(재해복구)', () => {
    const base = { id: 'a', section: 'License', category: '라이선스', item: 'On-premise (4Core)', unitLabel: '4Core', qty: 1, unitPrice: 200000000, discountPct: 50 } as QuoteItem;

    it('복원 경로(normalizeItems)가 구분 DR 을 재해복구로 바꾼다', () => {
        const [fixed] = normalizeItems([{ ...base, division: 'DR' }]);
        expect(fixed.division).toBe('재해복구');
    });

    it('앞뒤 공백이 있는 DR 도 바꾸고, 다른 구분값·직접 입력값은 그대로 둔다', () => {
        const out = normalizeItems([{ ...base, division: ' DR ' }, { ...base, division: '운영계' }, { ...base, division: 'DR 센터' }, { ...base }]);
        expect(out[0].division).toBe('재해복구');
        expect(out[1].division).toBe('운영계');
        expect(out[2].division).toBe('DR 센터');
        expect(out[3].division).toBeUndefined();
    });

    it('이전된 행도 여전히 구성 행으로 인식된다', () => {
        const [fixed] = normalizeItems([{ ...base, division: 'DR' }]);
        expect(isOnpremLayoutRow(fixed)).toBe(true);
    });
});

describe('구축형(onprem) 계산·meta', () => {
    const license = (overrides: Partial<QuoteItem> = {}): QuoteItem => ({
        id: 'l1', section: 'License', category: '구축형', division: '운영계', item: 'On-premise (4Core)',
        unitLabel: '4Core', qty: 2, unitPrice: 200000000, discountPct: 50, notes: '', ...overrides,
    });

    it('협의 필요 행은 단가가 있어도 정가·공급가 0원으로 합계에서 빠진다', () => {
        const items: QuoteItem[] = [
            license(),
            license({ id: 'n1', section: 'Labor', item: '이폼사인 연동', unitLabel: 'M/M', qty: 3, unitPrice: 10000000, discountPct: 0, negotiable: true }),
        ];
        const r = calculateQuote(items, 10);
        expect(r.rows[1].msrp).toBe(0);
        expect(r.rows[1].offer).toBe(0);
        expect(r.offerSum).toBe(200000000);
        expect(r.grand).toBe(220000000);
    });

    it('quoteCalcOptions: 구축형은 지원사업 계산·끝전 절사를 끈다', () => {
        const meta = { ...createDefaultMeta(), brandingMode: 'onprem' as const, sector: 'subsidy' as const, subsidyRate: 50, roundingUnit: 1000000 };
        expect(quoteCalcOptions(meta)).toEqual({ sector: 'general', subsidyRate: 0, roundingUnit: 0, annualSections: ['Tenant'] });
        const r = calculateQuote([license({ unitPrice: 200000001 })], 10, quoteCalcOptions(meta));
        expect(r.isSubsidy).toBe(false);
        expect(r.roundingCut).toBe(0);
    });

    it('quoteCalcOptions: 다른 종류는 meta 값을 그대로 넘긴다', () => {
        const meta = { ...createDefaultMeta(), brandingMode: 'default' as const, sector: 'subsidy' as const, subsidyRate: 30, roundingUnit: 10000 };
        expect(quoteCalcOptions(meta)).toEqual({ sector: 'subsidy', subsidyRate: 30, roundingUnit: 10000 });
    });

    it('새 견적 기본값에 구축형 설정이 들어 있다', () => {
        const m = createDefaultMeta();
        expect(m.projectName).toBe('');
        expect(m.paymentTerms).toBe(ONPREM_DEFAULT_PAYMENT_TERMS);
        expect(m.maintenanceRate).toBe(ONPREM_DEFAULT_MAINTENANCE_RATE);
        expect(m.freeMaintenanceMonths).toBe(ONPREM_DEFAULT_FREE_MAINTENANCE_MONTHS);
    });

    it('프로젝트명은 고객 값이라 초기화·앱 로드 복원 때 비우고, 유지보수 설정은 초기화·복원 모두 유지, 대금지불조건은 복원 때만 유지한다', () => {
        const prev = { ...createDefaultMeta(), projectName: '가상 전자계약 구축', paymentTerms: '현금 결제', maintenanceRate: 20, freeMaintenanceMonths: 24 };
        const reset = buildResetMeta(prev);
        expect(reset.projectName).toBe('');
        expect(reset.maintenanceRate).toBe(20);
        expect(reset.freeMaintenanceMonths).toBe(24);
        expect(reset.paymentTerms).toBe(ONPREM_DEFAULT_PAYMENT_TERMS);
        const restored = normalizeRestoredMeta(prev);
        expect(restored.projectName).toBe('');
        expect(restored.paymentTerms).toBe('현금 결제');
        expect(restored.maintenanceRate).toBe(20);
        expect(restored.freeMaintenanceMonths).toBe(24);
    });

    it('구축형 필드가 없는 옛 저장본은 기본값으로 채운다', () => {
        const old = { ...createDefaultMeta() };
        delete old.paymentTerms;
        delete old.maintenanceRate;
        delete old.freeMaintenanceMonths;
        delete old.projectName;
        const restored = normalizeRestoredMeta(old);
        expect(restored.paymentTerms).toBe(ONPREM_DEFAULT_PAYMENT_TERMS);
        expect(restored.maintenanceRate).toBe(ONPREM_DEFAULT_MAINTENANCE_RATE);
        expect(onpremMetaDefaults({ maintenanceRate: 150 }).maintenanceRate).toBe(ONPREM_DEFAULT_MAINTENANCE_RATE);
        expect(onpremMetaDefaults({}).projectName).toBe('');
    });
});

describe('mergeCategoryLabels (옛 저장본의 구분 이름)', () => {
    it('저장된 이름은 살리고 없는 구축형 구분은 기본 이름으로 채운다', () => {
        const merged = mergeCategoryLabels([{ section: 'SaaS', label: '문서(변경)' }]);
        expect(merged.find(l => l.section === 'SaaS')?.label).toBe('문서(변경)');
        expect(merged.find(l => l.section === 'License')?.label).toBe('라이선스(영구)');
        expect(merged.map(l => l.section)).toEqual(DEFAULT_CATEGORY_LABELS.map(l => l.section));
    });

    it('값이 없으면 기본 목록', () => {
        expect(mergeCategoryLabels(undefined)).toEqual(DEFAULT_CATEGORY_LABELS);
    });
});

describe('구축형 정가 합계 표시(showListPriceTotal) 분류 — 견적 설정', () => {
    it('초기화하면 꺼진다(기본값)', () => {
        expect(buildResetMeta({ ...createDefaultMeta(), showListPriceTotal: true }).showListPriceTotal).toBeUndefined();
    });
    it('앱 로드 복원에서는 유지된다', () => {
        expect(normalizeRestoredMeta({ ...createDefaultMeta(), showListPriceTotal: true }).showListPriceTotal).toBe(true);
    });
    it('이 필드가 없는 옛 저장본은 꺼진 것으로 읽힌다', () => {
        const { showListPriceTotal: _omit, ...old } = { ...createDefaultMeta(), showListPriceTotal: undefined };
        expect(normalizeRestoredMeta(old).showListPriceTotal === true).toBe(false);
    });
});

describe('구축형 테넌트(연간) 분리 — calculateQuote annualSections', () => {
    const base = { category: '구축형', unitLabel: '식', notes: '' };
    const items = [
        { ...base, id: 'l', section: 'License' as const, item: 'On-premise (4Core)', qty: 2, unitPrice: 200000000, discountPct: 50 },
        { ...base, id: 't', section: 'Tenant' as const, item: '가상 테넌트', qty: 10, unitPrice: 150000, discountPct: 0 },
        { ...base, id: 'n', section: 'Labor' as const, item: '가상 연동', qty: 1, unitPrice: 30000000, discountPct: 0, negotiable: true },
    ];
    it('구축형은 테넌트 금액을 정가합계·공급가액·부가세·합계·할인율에서 빼고 annualOfferSum 으로 돌려준다', () => {
        const r = calculateQuote(items, 10, quoteCalcOptions({ ...createDefaultMeta(), brandingMode: 'onprem' }));
        expect(r.offerSum).toBe(200000000);
        expect(r.msrpSum).toBe(400000000);
        expect(r.vat).toBe(20000000);
        expect(r.grand).toBe(220000000);
        expect(r.discountAmount).toBe(200000000);
        expect(Math.round(r.totalDiscountPct)).toBe(50);
        expect(r.annualOfferSum).toBe(1500000);
        // 행 금액은 그대로 계산한다(테넌트 구분 표와 소계에 쓴다)
        expect(r.rows.find(x => x.id === 't')?.offer).toBe(1500000);
    });
    it('일반 견적서(annualSections 없음)는 모든 행이 합계에 들어간다', () => {
        const r = calculateQuote(items, 10, quoteCalcOptions({ ...createDefaultMeta(), brandingMode: 'default' }));
        expect(r.offerSum).toBe(201500000);
        expect(r.annualOfferSum).toBe(0);
    });
});

describe('구축형 구분별 참고 문구(onpremSectionNotes) 분류', () => {
    const custom = { License: '! 가상 라이선스 문구', Labor: '' };
    it('견적 내용이라 초기화하면 기본값(키 없음)으로 돌아간다', () => {
        expect(buildResetMeta({ ...createDefaultMeta(), onpremSectionNotes: custom }).onpremSectionNotes).toBeUndefined();
    });
    it('앱 로드 복원에서는 유지된다', () => {
        expect(normalizeRestoredMeta({ ...createDefaultMeta(), onpremSectionNotes: custom }).onpremSectionNotes).toEqual(custom);
    });
    it('품목 비고·등급은 계산에 영향이 없고 그대로 남는다', () => {
        const items = [{ id: 'l1', section: 'Labor' as const, category: '구축형', item: '가상 용역', unitLabel: 'M/M', qty: 2.5, unitPrice: 10000000, discountPct: 0, notes: '', grade: '특급', remark: '* 비상주' }];
        const r = calculateQuote(items, 10, quoteCalcOptions({ ...createDefaultMeta(), brandingMode: 'onprem' }));
        expect(r.offerSum).toBe(25000000);
        expect(r.rows[0].grade).toBe('특급');
        expect(r.rows[0].remark).toBe('* 비상주');
    });
});

describe('hadCustomerInfo', () => {
  it('비워질 고객사 칸에 값이 있었을 때만 true', async () => {
    const { hadCustomerInfo } = await import('./useQuote');
    expect(hadCustomerInfo({ customerName: '(주)가나' })).toBe(true);
    expect(hadCustomerInfo({ projectName: '구축 사업' })).toBe(true);
    expect(hadCustomerInfo({ customerName: '  ', contactName: '홍길동' })).toBe(false);
    expect(hadCustomerInfo({})).toBe(false);
  });
});

// 2026-12-15 사용자 보고: 구축형 견적 하단에 SaaS 문구 8줄. 앱 로드 복원(템플릿·기록도 같은 ensureMetaDefaults)에서 구축형 세트로 맞춘다.
describe('normalizeRestoredMeta 구축형 참고사항', () => {
    const SAAS_ONLY = /문서 사용기한|문서 소진|클라우드 서비스 업데이트|Trial|이용약관|계약기간|전자계약 서비스 eformsign 도입/;
    it('구축형 + 고치지 않은 충전형 문구(버그 때 저장된 모양)는 구축형 세트로 바뀐다', () => {
        const restored = normalizeRestoredMeta({ ...createDefaultMeta(), brandingMode: 'onprem', referenceNotes: [...DEFAULT_REFERENCE_NOTES] }, []);
        expect(restored.referenceNotes).toEqual([...ONPREM_REFERENCE_NOTES]);
        expect(restored.referenceNotes.filter(n => SAAS_ONLY.test(n))).toEqual([]);
    });
    it('구축형 + 빈 참고사항은 충전형이 아니라 구축형 세트로 채운다', () => {
        const restored = normalizeRestoredMeta({ ...createDefaultMeta(), brandingMode: 'onprem', referenceNotes: [] });
        expect(restored.referenceNotes).toEqual([...ONPREM_REFERENCE_NOTES]);
    });
    it('손으로 고친 참고사항은 그대로 둔다', () => {
        const edited = [...DEFAULT_REFERENCE_NOTES, '가상 추가 문장'];
        const restored = normalizeRestoredMeta({ ...createDefaultMeta(), brandingMode: 'onprem', referenceNotes: edited });
        expect(restored.referenceNotes).toEqual(edited);
    });
    it('PR #29 때 저장한 옛 유지보수 기본 문구는 지금 기본 문구로 바뀌고, 나머지 줄은 그대로다', () => {
        const saved = ONPREM_REFERENCE_NOTES.map(n => (n === ONPREM_MAINTENANCE_NOTE ? ONPREM_LEGACY_MAINTENANCE_NOTE : n));
        const restored = normalizeRestoredMeta({ ...createDefaultMeta(), brandingMode: 'onprem', referenceNotes: [...saved, '가상 추가 문장'] }, []);
        expect(restored.referenceNotes).toEqual([...ONPREM_REFERENCE_NOTES, '가상 추가 문장']);
    });
    it('옛 유지보수 문구를 한 글자라도 고쳤으면 바꾸지 않는다', () => {
        const edited = ONPREM_REFERENCE_NOTES.map(n => (n === ONPREM_MAINTENANCE_NOTE ? `${ONPREM_LEGACY_MAINTENANCE_NOTE} 가상` : n));
        const restored = normalizeRestoredMeta({ ...createDefaultMeta(), brandingMode: 'onprem', referenceNotes: edited }, []);
        expect(restored.referenceNotes).toEqual(edited);
    });
    it('일반용 + 고치지 않은 구축형 문구는 SaaS 세트로 바뀐다', () => {
        const restored = normalizeRestoredMeta({ ...createDefaultMeta(), brandingMode: 'default', referenceNotes: [...ONPREM_REFERENCE_NOTES] }, []);
        expect(restored.referenceNotes).toEqual([...DEFAULT_REFERENCE_NOTES]);
    });
});

describe('앱 로드 복원은 품목 기준 참고사항을 마운트 뒤에도 유지한다', () => {
    beforeEach(() => localStorage.clear());
    const subItem = { id: 's1', section: 'SaaS', category: '구독형', item: '구독형 Business', unitLabel: '월', qty: 1, unitPrice: 1000, discountPct: 0, notes: '' };

    it('대조군: 사용자 기본값이 없으면 훅 결과가 normalizeRestoredMeta(meta, items)와 같다', () => {
        const meta = { ...createDefaultMeta(), brandingMode: 'default' as const, referenceNotes: [...ONPREM_REFERENCE_NOTES] };
        localStorage.setItem(DATA_KEY, JSON.stringify({ meta, items: [subItem] }));
        const expected = normalizeRestoredMeta(meta, [subItem as unknown as QuoteItem]).referenceNotes;
        const { result } = renderHook(() => useQuote());
        expect(expected).toEqual([...SUBSCRIPTION_REFERENCE_NOTES]);
        expect(result.current.meta.referenceNotes).toEqual(expected);
    });

    it('구독형 사용자 기본값 + 구독형 품목뿐인 일반용 견적을 다시 열어도 구독형 기본값이 유지된다', () => {
        writeCustomNotes('subscription', [...ONPREM_REFERENCE_NOTES]);
        const meta = { ...createDefaultMeta(), brandingMode: 'default' as const, referenceNotes: [...ONPREM_REFERENCE_NOTES] };
        localStorage.setItem(DATA_KEY, JSON.stringify({ meta, items: [subItem] }));
        const expected = normalizeRestoredMeta(meta, [subItem as unknown as QuoteItem]).referenceNotes;
        const { result } = renderHook(() => useQuote());
        expect(result.current.meta.referenceNotes).toEqual(expected);
    });

    it('저장본이 없는 첫 사용은 기본 참고사항으로 시작한다', () => {
        const { result } = renderHook(() => useQuote());
        expect(result.current.meta.referenceNotes.length).toBeGreaterThan(0);
        expect(result.current.meta.brandingMode).toBeDefined();
    });
});
