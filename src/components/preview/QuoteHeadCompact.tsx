import { KeepTogether } from './KeepTogether';
import React from 'react';
import type { QuoteMeta } from '../../types';
import { SUPPLIER_PROFILE } from '../../constants';
import { LABELS } from './previewModel';

interface QuoteHeadCompactProps {
  meta: QuoteMeta;
  /** 제목(AI 견적서는 아이콘 포함) */
  title: React.ReactNode;
  /** 'YYYY-MM-DD' → 날짜 + 요일 */
  renderDate: (dateStr: string) => React.ReactNode;
  validityMonths: number;
  dueDateStr: string;
  contactEmailText: string;
  hasContactPhone: boolean;
  /** 대표이사 이름 옆에 둘 직인 이미지(표시) 또는 「(직인 생략)」(생략). 숨김·이미지 없음이면 null */
  seal: React.ReactNode;
  /** true 면 이름 뒤에 「(인)」과 그 위에 겹친 점선 네모 「직인 생략」(도장 자리 표시). 숨김·직인 생략 상태에서 켠다. 도장 그림은 그리지 않는다 */
  omitMark?: boolean;
  /** 구축형만 넘긴다. 빈 값이면 그 줄을 숨긴다 */
  projectName?: string;
  paymentTerms?: string;
  /** 견적금액(VAT 포함). 머리에서 네이비로 강조하는 유일한 값이다 */
  amount: React.ReactNode;
}

/** 「·」로 이은 한 줄. 항목마다 줄바꿈 금지로 묶어 꺾이면 구분점에서만 꺾인다. 빈 항목은 뺀다. */
const Joined: React.FC<{ parts: React.ReactNode[] }> = ({ parts }) => {
  const kept = parts.filter(p => p !== null && p !== undefined && p !== false && p !== '');
  return (
    <>
      {kept.map((p, i) => (
        <React.Fragment key={i}>
          {i > 0 && <span className="qd-hd-dot">{' · '}</span>}
          <span className="qd-nb">{p}</span>
        </React.Fragment>
      ))}
    </>
  );
};

const Row: React.FC<{ label: string; testId?: string; children: React.ReactNode }> = ({ label, testId, children }) => (
  <div className="qd-hd-r" data-testid={testId}>
    <span className="qd-hd-k">{label}</span>
    <span className="qd-hd-v">{children}</span>
  </div>
);

/** 도장 자리 표시: 「(인)」 위에 회색 점선 네모와 두 줄 글자. 자리를 차지하지 않아(절대 위치) 줄 높이가 늘지 않는다 */
const SealOmitMark: React.FC = () => (
  <span className="qd-hd-in" data-testid="seal-omit-mark">
    {'(인)'}
    <span className="qd-hd-omit" aria-label="직인 생략">
      <span>직인</span>
      <span>생략</span>
    </span>
  </span>
);

type Cell = React.ReactNode;

/**
 * 왼쪽(받는 쪽)·오른쪽(공급자) 칸을 각자 위에서부터 채워 같은 순번끼리 한 줄로 짝짓는다. 짝마다 높이가 같아 가로 선이 두 칸에서 한 줄로 맞는다.
 * 한쪽만 남은 줄은 그 칸이 표 폭 전체를 쓴다(빈 칸을 그리지 않는다). 칸 안 글자는 세로 가운데에 맞춘다(직인 때문에 줄이 높아져도 양쪽이 같은 기준).
 */
const PairGrid: React.FC<{ left: Cell[]; right: Cell[] }> = ({ left, right }) => {
  const l = left.filter(Boolean);
  const r = right.filter(Boolean);
  const rows = Math.max(l.length, r.length);
  return (
    <div className="qd-hd-grid">
      {Array.from({ length: rows }, (_, i) => {
        const [lc, rc] = [l[i] ?? null, r[i] ?? null];
        const solo = !lc || !rc;
        return (
          <React.Fragment key={i}>
            {lc && <div className={`qd-hd-c${solo ? ' qd-hd-c-solo' : ''}`}>{lc}</div>}
            {rc && <div className={`qd-hd-c qd-hd-c-r${solo ? ' qd-hd-c-solo' : ''}`}>{rc}</div>}
          </React.Fragment>
        );
      })}
    </div>
  );
};

/**
 * 촘촘한 견적서 머리(구축형 기본, 2026-12-15 사용자 결정 「A안」). 로고·제목·견적번호 한 줄 아래에 「라벨: 값」 표 하나를 둔다.
 * 읽는 순서 = 무엇을(표 첫 줄: 프로젝트명), 누가 누구에게(왼쪽 받는 쪽: 고객사·담당자·견적금액·대금지불조건 / 오른쪽 공급자: 회사·사업자등록번호,
 * 대표이사(+직인), 주소·연락처, 영업 담당자). 두 열이 각자 위에서부터 4줄씩이라 빈 칸이 없다. 모든 줄의 라벨 폭이 같아 값 시작선이 칸마다 한 줄로 맞는다.
 * 빈 값 줄은 그리지 않는다. 칸마다 네이비 제목 띠를 두지 않아 3칸 머리보다 40% 이상 낮다.
 */
export const QuoteHeadCompact: React.FC<QuoteHeadCompactProps> = ({
  meta,
  title,
  renderDate,
  validityMonths,
  dueDateStr,
  contactEmailText,
  hasContactPhone,
  seal,
  omitMark = false,
  projectName,
  paymentTerms,
  amount,
}) => {
  const customerLine = [meta.customerManager, meta.customerEmail, meta.customerContact].filter(Boolean);
  const salesPhones: React.ReactNode[] = hasContactPhone
    ? [meta.contactMobile && `휴대전화 ${meta.contactMobile}`, meta.contactDirect && `직통 ${meta.contactDirect}`]
    : [SUPPLIER_PROFILE.salesContact];
  return (
    <div className="qd-hd" data-testid="quote-head-compact">
      <div className="qd-hd-top">
        <div className="qd-hd-brand">
          <img className="qd-hd-logo-e" src="/design-d/eformsign-logo-blue.png" alt="eformsign 로고" />
          <span className="qd-thin-vr" />
          <h1 className="qd-title qd-hd-title">{title}</h1>
        </div>
        {/* 견적번호·견적일·견적 기한은 제목 줄 오른쪽 두 줄로 둔다(표 안의 첫 줄은 프로젝트명이 쓴다) */}
        <div className="qd-hd-meta">
          <p>
            <span className="qd-hd-k">{LABELS.quoteNo}</span>
            <span className="qd-num">{meta.quoteNo || 'FORCS-EFS-XX-0000000'}</span>
          </p>
          <p>
            <span className="qd-nb">
              <span className="qd-hd-k">{LABELS.quoteDate}</span>
              <span className="qd-num">{meta.quoteDate ? renderDate(meta.quoteDate) : '-'}</span>
            </span>
            <span className="qd-nb">
              <span className="qd-hd-k">{LABELS.validity}</span>
              <span className="qd-num">{renderDate(dueDateStr)}</span>
              <small>{` (견적일로부터 ${validityMonths}개월)`}</small>
            </span>
          </p>
        </div>
        <img className="qd-hd-logo-f" src="/design-d/forcs-ci-en-original.png" alt="FORCS 로고" />
      </div>

      <div className="qd-hd-tbl">
        {/* 프로젝트명 = 이 견적의 「무엇을」. 고객사명과 같은 크기·굵기로 표 첫 줄에 둔다. 없으면 줄째 숨긴다 */}
        {projectName && (
          <div className="qd-hd-proj">
            <Row label={LABELS.projectName} testId="onprem-project">
              <span className="qd-hd-nm">{projectName}</span>
            </Row>
          </div>
        )}
        <PairGrid
          left={[
            <Row label={LABELS.billTo}>
              <span className="qd-hd-nm"><KeepTogether text={meta.customerName || '고객사명'} /></span>
            </Row>,
            customerLine.length > 0 && (
              <Row label="담당자">
                <Joined parts={customerLine} />
              </Row>
            ),
            <Row label={LABELS.quoteAmount} testId="quote-head-amount">
              <span className="qd-hd-amt">{amount}</span>
            </Row>,
            paymentTerms && (
              <Row label={LABELS.paymentTerms} testId="onprem-payment">
                {paymentTerms}
              </Row>
            ),
          ]}
          right={[
            <Row label={LABELS.supplier}>
              <Joined
                parts={[
                  <span className="qd-hd-nm">{SUPPLIER_PROFILE.companyName}</span>,
                  <>{'사업자등록번호 '}<span className="qd-num">{SUPPLIER_PROFILE.bizNo}</span></>,
                ]}
              />
            </Row>,
            // 직인은 대표이사 이름 바로 옆에 둔다. 이 줄만 직인 높이만큼 커지고 라벨·값은 세로 가운데로 맞는다
            <Row label="대표이사">
              <span className="qd-hd-ceo">
                <span>{SUPPLIER_PROFILE.ceoName}</span>
                {seal}
                {omitMark && <SealOmitMark />}
              </span>
            </Row>,
            <Row label="주소·연락처">
              <Joined
                parts={[
                  `${SUPPLIER_PROFILE.address} ${SUPPLIER_PROFILE.addressBuilding}`,
                  SUPPLIER_PROFILE.email,
                  <span className="qd-num">{SUPPLIER_PROFILE.tel}</span>,
                ]}
              />
            </Row>,
            <Row label={LABELS.contact}>
              <Joined
                parts={[
                  <>
                    {meta.contactName || SUPPLIER_PROFILE.salesManager}
                    {meta.contactTitle && <small>{` ${meta.contactTitle}`}</small>}
                  </>,
                  contactEmailText,
                  ...salesPhones.map(p => (p ? <span className="qd-num">{p}</span> : null)),
                ]}
              />
            </Row>,
          ]}
        />
      </div>
    </div>
  );
};
