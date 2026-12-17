import { KeepTogether } from './KeepTogether';
import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { toKRW, nf } from '../../utils/formatters';
import type { CalculatedRow, QuoteMeta } from '../../types';
import { SUPPLIER_PROFILE } from '../../constants';
import { SealImage } from './SealImage';
import { SealOmitMark } from './SealOmitMark';
import { SEAL_DEFAULT_SIZE } from '../../utils/sealImage';
import { renderReferenceNote } from '../../utils/referenceNotes';
import {
  PreviewPanelProps,
  CategoryGroup,
  LABELS,
  normalizeRichText,
  discountedUnitPrice,
  isAmountBlank,
  getDayName,
  getPreviewModel,
} from './previewModel';
import { QuoteFooterD } from './QuoteFooterD';
import { QuoteHeadCompact } from './QuoteHeadCompact';
import { headLayoutFor } from './headLayout';
import { footerLayoutFor } from './footerLayout';
import { selectFooterKind } from './quoteFooterKind';
import { applyReferenceNoteOverage } from './overageNotice';
import { referenceNoteTierMode } from '../../utils/planType';
import { getQuoteTitleText } from './quoteTitle';
import { paginate, measureFlowPaper, type PageSpec } from './pagination';
import {
  buildOnpremNoteVars,
  onpremSettings,
  toKoreanAmountWords,
  emphasizeHtmlLines,
  hasOnpremRemark,
  isOnpremSection,
  onpremSectionNote,
  splitNoteLines,
  onpremSubtotalLabel,
  type OnpremGroup,
} from '../../utils/onpremQuote';
import './quotePreviewD.css';

/** 표 한 행의 그리기 단위. 구분 행(cat)·품목 행(item)·구축형 소계 행(sub)을 한 줄로 편 것이다. */
type RenderRow =
  | { key: string; type: 'cat'; label: string; cont?: boolean }
  | { key: string; type: 'item'; row: CalculatedRow }
  | { key: string; type: 'sub'; label: string; amount: number | null }
  /** 구축형 인건비 구분의 열 이름 행(구분·항목·등급·M/M·공급단가·할인율·최종 공급가·비고) */
  | { key: string; type: 'laborHead' }
  /** 구축형 구분 표 바로 아래의 참고 문구 */
  | { key: string; type: 'secNote'; text: string };

const flattenGroups = (groups: CategoryGroup[]): RenderRow[] =>
  groups.flatMap(({ section, label, rows }): RenderRow[] => [
    { key: `cat-${section}`, type: 'cat', label },
    ...rows.map((row): RenderRow => ({ key: row.id, type: 'item', row })),
  ]);

/** 구축형: 「① 라이선스(영구)」 구분 행 → 품목 행 → 「① 소계 (VAT 별도)」 행. 쪽 나누기는 같은 행 목록을 쓴다. */
const flattenOnpremGroups = (groups: OnpremGroup[], sectionNotes: QuoteMeta['onpremSectionNotes']): RenderRow[] =>
  groups.flatMap(({ section, label, no, rows, subtotal, annual }): RenderRow[] => {
    const note = isOnpremSection(section) ? onpremSectionNote(sectionNotes, section) : '';
    return [
      { key: `cat-${section}`, type: 'cat', label: `${no} ${label}` },
      ...(section === 'Labor' ? [{ key: 'labor-head', type: 'laborHead' } as const] : []),
      ...rows.map((row): RenderRow => ({ key: row.id, type: 'item', row })),
      { key: `sub-${section}`, type: 'sub', label: onpremSubtotalLabel({ no, annual }), amount: subtotal },
      ...(splitNoteLines(note).length ? [{ key: `note-${section}`, type: 'secNote', text: note } as const] : []),
    ];
  });

const buildRenderRows = (model: ReturnType<typeof getPreviewModel>, meta: QuoteMeta): RenderRow[] =>
  model.onprem ? flattenOnpremGroups(model.onprem.groups, meta.onpremSectionNotes) : flattenGroups(model.groups);

/** 여러 줄 글(비고·구분 참고 문구). 「!」 줄은 강조 span 으로 그린다. */
const NoteLines: React.FC<{ text: string | undefined; className?: string }> = ({ text, className }) => {
  const lines = splitNoteLines(text);
  if (!lines.length) return null;
  return (
    <div className={className}>
      {lines.map((l, i) => (
        <div key={i} className={l.emphasis ? 'qd-em' : undefined}>{l.text || '\u00a0'}</div>
      ))}
    </div>
  );
};


interface QuotePaperProps extends PreviewPanelProps {
  id?: string;
  className?: string;
  /** 이 용지에 그릴 표 행. 생략하면 전부 */
  rows?: RenderRow[];
  /** 'full' = 1쪽 머리(견적서 종류에 따라 3칸 또는 촘촘한 표, headLayout.ts), 'thin' = 2쪽부터의 얇은 연속 머리 */
  head?: 'full' | 'thin';
  /** 합계·결제정보·비고·하단. 마지막 쪽(또는 한 장)에만 true */
  showTail?: boolean;
  /** 쪽 번호. 쪽이 하나뿐이면 넘기지 않는다 */
  pageNo?: { n: number; total: number };
}

/**
 * 차분한 비즈니스형 견적서 용지 한 장. 한 장 모드는 이것 하나, 여러 쪽 모드는 쪽마다 하나를 그린다.
 * 시안: docs/design-mode/mock-d-business.html. 표시 항목과 규칙은 getPreviewModel 이 정한다.
 */
const QuotePaper: React.FC<QuotePaperProps> = ({
  meta,
  calculation,
  categoryLabels,
  id,
  className,
  rows: rowsProp,
  head = 'full',
  showTail = true,
  pageNo,
}) => {
  const model = getPreviewModel(meta, calculation, categoryLabels);
  const {
    onprem,
    isStamped,
    showSealOmitMark,
    isSubsidy,
    discountLabel,
    discountAmountLabel,
    showRowDiscount,
    validityMonths,
    dueDateStr,
    hasEnterprise,
    showDiscountLines,
    showSubsidyLine,
    showRoundingLine,
    contactEmailText,
    hasContactPhone,
  } = model;
  const renderRows = rowsProp ?? buildRenderRows(model, meta);
  const onpremInfo = onprem ? onpremSettings(meta) : null;
  // 구독형이 Personal 뿐이면 Personal 수치로, Business 와 Personal 이 함께 있으면 두 수치를 나란히 렌더 때 보인다(저장 문구는 그대로)
  const noteTier = referenceNoteTierMode(calculation.rows);

  const headLayout = headLayoutFor(meta.brandingMode);
  const footerCompact = footerLayoutFor(meta.brandingMode) === 'compact';
  // 촘촘한 머리의 견적금액. 구축형은 한글 금액까지, SaaS(비교용 쿼리로만 켬)는 숫자만. 이 머리면 총계 아래 견적금액 줄은 두지 않는다(같은 값 두 번 금지).
  const headAmount = onprem ? (
    <>
      {`금 ${toKoreanAmountWords(onprem.grandTotal)} 원정 `}
      <span className="qd-nb qd-num">{`(${nf.format(Math.round(onprem.grandTotal))})`}</span>
      <span className="qd-hd-vat">{' / VAT 포함'}</span>
    </>
  ) : (
    <>
      <span className="qd-nb qd-num">{toKRW(calculation.grand)}</span>
      <span className="qd-hd-vat">{' (VAT 포함)'}</span>
    </>
  );
  // 구축형 비고 열: 모든 행의 비고가 비면 숨기고 그 폭을 항목 열(폭 미지정 col)이 받는다
  const showRemark = onprem ? hasOnpremRemark(onprem.groups) : false;
  const colSpan = (onprem ? (showRemark ? 7 : 6) : 4) + (showRowDiscount ? 1 : 0);
  const sealSize = meta.sealSize ?? SEAL_DEFAULT_SIZE; // 직인 상자 높이(px). 가로는 이미지 비율대로

  const renderTitle = () => {
    if (meta.brandingMode === 'ai') {
      return (
        <>
          이폼사인 <img src="/ai-icon.png" alt="AI" /> 견적서
        </>
      );
    }
    return getQuoteTitleText(meta.brandingMode);
  };

  const renderDate = (dateStr: string) => (
    <>
      <span className="qd-nb">{dateStr}</span> <small>{`(${getDayName(dateStr)})`}</small>
    </>
  );

  // 직인은 업로드한 이미지로만 보인다(2026-12-15 사용자 지시: 가짜 도장 그림 금지). 「직인 표시」인데 이미지가 없으면 대표이사명만.
  // 숨김·직인 생략이면 견적서 종류와 상관없이 점선 네모 「직인 생략」(SealOmitMark)을 그린다(2026-12-16 구축형과 같게, 2026-12-17 부터 「(인)」 글자 없음).
  const renderSeal = () => {
    if (showSealOmitMark) return <SealOmitMark />;
    if (isStamped) {
      return meta.sealImage ? (
        <SealImage
          className="qd-seal-img"
          src={meta.sealImage}
          boxHeight={sealSize}
          style={{ marginLeft: `${meta.sealOffsetX ?? 0}px`, marginTop: `${meta.sealOffsetY ?? 0}px` }}
        />
      ) : null;
    }
    return null;
  };

  return (
    <div id={id} className={`paper qd-paper${className ? ` ${className}` : ''}`}>
      <div className="qd-body">
        {head === 'thin' ? (
          <div className="qd-thin">
            <div className="qd-thin-l">
              <img className="qd-logo-e" src="/design-d/eformsign-logo-blue.png" alt="eformsign 로고" />
              <span className="qd-thin-vr" />
              <p className="qd-thin-t">{renderTitle()}</p>
            </div>
            <div className="qd-thin-r">
              <span>
                <span className="qd-k">{LABELS.quoteNo}</span>
                <span className="qd-v qd-num">{meta.quoteNo || 'FORCS-EFS-XX-0000000'}</span>
              </span>
              <span>
                <span className="qd-k">{LABELS.billTo}</span>
                <span className="qd-v qd-cust"><KeepTogether text={meta.customerName || '고객사명'} /></span>
              </span>
            </div>
          </div>
        ) : headLayout === 'compact' ? (
          <QuoteHeadCompact
            meta={meta}
            title={renderTitle()}
            renderDate={renderDate}
            validityMonths={validityMonths}
            dueDateStr={dueDateStr}
            contactEmailText={contactEmailText}
            hasContactPhone={hasContactPhone}
            seal={isStamped ? renderSeal() : null}
            omitMark={showSealOmitMark}
            projectName={onpremInfo?.projectName.trim() || undefined}
            paymentTerms={onpremInfo?.paymentTerms.trim() || undefined}
            amount={headAmount}
          />
        ) : (
        <>
        <div className="qd-logos">
          <img className="qd-logo-e" src="/design-d/eformsign-logo-blue.png" alt="eformsign 로고" />
          <img className="qd-logo-f" src="/design-d/forcs-ci-en-original.png" alt="FORCS 로고" />
        </div>

        <div className="qd-titlebar">
          <h1 className="qd-title">{renderTitle()}</h1>
          <div className="qd-meta">
            <span className="qd-k">{LABELS.quoteNo}</span>
            <span className="qd-k">{LABELS.quoteDate}</span>
            <span className="qd-k">
              {`${LABELS.validity} `}<span>{`(견적일로부터 ${validityMonths}개월)`}</span>
            </span>
            <span className="qd-v qd-num">{meta.quoteNo || 'FORCS-EFS-XX-0000000'}</span>
            <span className="qd-v qd-num">{meta.quoteDate ? renderDate(meta.quoteDate) : '-'}</span>
            <span className="qd-v qd-num">{renderDate(dueDateStr)}</span>
          </div>
        </div>

        <div className="qd-three">
          <div>
            <h3>{LABELS.supplier}</h3>
            <div className="qd-bd">
              <p className="qd-nm">{SUPPLIER_PROFILE.companyName}</p>
              <p>
                {SUPPLIER_PROFILE.address} {SUPPLIER_PROFILE.addressBuilding}
              </p>
              <p>
                {'사업자등록번호 '}<span className="qd-nb qd-num">{SUPPLIER_PROFILE.bizNo}</span>
              </p>
              <p>
                {`${SUPPLIER_PROFILE.email} · `}<span className="qd-nb qd-num">{SUPPLIER_PROFILE.tel}</span>
              </p>
              <div className="qd-ceo">
                <span className="qd-nb">{`대표이사 ${SUPPLIER_PROFILE.ceoName}`}</span>
                {renderSeal()}
              </div>
            </div>
          </div>
          <div>
            <h3>{LABELS.billTo}</h3>
            <div className="qd-bd">
              <p className="qd-nm"><KeepTogether text={meta.customerName || '고객사명'} /></p>
              {meta.customerManager && <p>{meta.customerManager}</p>}
              {meta.customerEmail && <p>{meta.customerEmail}</p>}
              {meta.customerContact && <p className="qd-num">{meta.customerContact}</p>}
              {/* 구축형: 프로젝트는 고객사 칸 빈자리에 한 줄로 넣는다(별도 상자로 세로를 늘리지 않는다) */}
              {onpremInfo?.projectName && (
                <p className="qd-op-kv" data-testid="onprem-project">
                  <span>{LABELS.projectName}</span> {onpremInfo.projectName}
                </p>
              )}
            </div>
          </div>
          <div>
            <h3>{LABELS.contact}</h3>
            <div className="qd-bd">
              <p className="qd-nm">
                {meta.contactName || SUPPLIER_PROFILE.salesManager}
                {meta.contactTitle && <> <small>{meta.contactTitle}</small></>}
              </p>
              <p>{contactEmailText}</p>
              {meta.contactMobile && <p className="qd-num">{`휴대전화 ${meta.contactMobile}`}</p>}
              {meta.contactDirect && <p className="qd-num">{`직통 ${meta.contactDirect}`}</p>}
              {!hasContactPhone && <p className="qd-num">{SUPPLIER_PROFILE.salesContact}</p>}
              {onpremInfo?.paymentTerms && (
                <p className="qd-op-kv" data-testid="onprem-payment">
                  <span>{LABELS.paymentTerms}</span> {onpremInfo.paymentTerms}
                </p>
              )}
            </div>
          </div>
        </div>
        </>
        )}

        <table className={`qd-items${onprem ? ' qd-op' : ''}`}>
          {onprem ? (
            <colgroup>
              <col style={{ width: '86px' }} />
              <col />
              <col style={{ width: '72px' }} />
              <col style={{ width: '58px' }} />
              <col style={{ width: '132px' }} />
              {showRowDiscount && <col style={{ width: '68px' }} />}
              <col style={{ width: '140px' }} />
              {showRemark && <col style={{ width: '150px' }} />}
            </colgroup>
          ) : (
            <colgroup>
              <col />
              <col style={{ width: '90px' }} />
              <col style={{ width: '130px' }} />
              {showRowDiscount && <col style={{ width: '90px' }} />}
              <col style={{ width: '170px' }} />
            </colgroup>
          )}
          <thead>
            {onprem ? (
              <tr>
                <th>{LABELS.opDivision}</th>
                <th className="qd-op-l">{LABELS.itemDesc}</th>
                <th className="qd-op-c">{LABELS.opUnit}</th>
                <th>{LABELS.opQty}</th>
                <th>{LABELS.opPrice}</th>
                {showRowDiscount && <th>{discountLabel}</th>}
                <th>{LABELS.opAmount}</th>
                {showRemark && <th className="qd-op-l">{LABELS.opRemark}</th>}
              </tr>
            ) : (
              <tr>
                <th>{LABELS.itemDesc}</th>
                <th>{LABELS.qty}</th>
                <th>{LABELS.price}</th>
                {showRowDiscount && <th>{discountLabel}</th>}
                <th>{LABELS.amount}</th>
              </tr>
            )}
          </thead>
          <tbody>
            {renderRows.map(r =>
              r.type === 'sub' ? (
                <tr key={r.key} className="qd-op-sub">
                  <td colSpan={colSpan - (showRemark ? 2 : 1)}>{r.label}</td>
                  <td className="qd-r qd-num qd-amt">{r.amount === null ? '협의 필요' : nf.format(r.amount)}</td>
                  {showRemark && <td />}
                </tr>
              ) : r.type === 'laborHead' ? (
                <tr key={r.key} className="qd-op-lhead" data-testid="onprem-labor-head">
                  <td>{LABELS.opDivision}</td>
                  <td>{LABELS.itemDesc}</td>
                  <td className="qd-op-c">{LABELS.opGrade}</td>
                  <td className="qd-r">{LABELS.opMm}</td>
                  <td className="qd-r">{LABELS.opLaborPrice}</td>
                  {showRowDiscount && <td className="qd-r">{discountLabel}</td>}
                  <td className="qd-r">{LABELS.opLaborAmount}</td>
                  {showRemark && <td>{LABELS.opRemark}</td>}
                </tr>
              ) : r.type === 'secNote' ? (
                <tr key={r.key} className="qd-op-secnote" data-testid="onprem-section-note">
                  <td colSpan={colSpan}>
                    <NoteLines text={r.text} />
                  </td>
                </tr>
              ) : r.type === 'cat' ? (
                <tr key={r.key} className="qd-cat">
                  <td colSpan={colSpan}>
                    {r.label}
                    {r.cont && <span className="qd-cont">{' (계속)'}</span>}
                  </td>
                </tr>
              ) : (
                (() => {
                  const row = r.row;
                  const noteHtml = row.notes || row.note || '';
                  if (onprem) {
                    return (
                      <tr key={r.key} data-negotiable={row.negotiable ? 'true' : undefined}>
                        <td className="qd-op-div">{row.division ?? ''}</td>
                        <td className="qd-item">
                          <b><KeepTogether text={row.item} /></b>
                          {noteHtml && (
                            <div className="qd-note" dangerouslySetInnerHTML={{ __html: emphasizeHtmlLines(normalizeRichText(noteHtml)) }} />
                          )}
                        </td>
                        <td className="qd-op-c">{row.section === 'Labor' ? row.grade ?? '' : row.unitLabel}</td>
                        <td className="qd-r qd-num">{nf.format(row.qty)}</td>
                        <td className="qd-r qd-num qd-amt">
                          {row.negotiable ? '-' : typeof row.unitPrice === 'number' ? nf.format(row.unitPrice) : row.unitPrice || '-'}
                        </td>
                        {showRowDiscount && (
                          <td className="qd-r qd-num">{!row.negotiable && row.discountPct > 0 ? `${Math.round(row.discountPct)}%` : '-'}</td>
                        )}
                        <td className="qd-r qd-num qd-amt">
                          {row.negotiable ? '협의 필요' : isAmountBlank(row) ? '-' : <b>{nf.format(row.offerPrice)}</b>}
                        </td>
                        {showRemark && (
                          <td className="qd-op-rmk">
                            <NoteLines text={row.remark} />
                          </td>
                        )}
                      </tr>
                    );
                  }
                  return (
                    <tr key={r.key}>
                      <td className="qd-item">
                        <b><KeepTogether text={row.item} /></b>
                        {noteHtml && (
                          <div
                            className="qd-note"
                            dangerouslySetInnerHTML={{ __html: normalizeRichText(noteHtml) }}
                          />
                        )}
                      </td>
                      <td className="qd-r qd-num">{nf.format(row.qty)}</td>
                      <td className="qd-r qd-num">
                        {typeof row.unitPrice === 'number' ? (
                          <>
                            {nf.format(row.unitPrice)}
                            {showRowDiscount && row.discountPct > 0 && (
                              <em>{`→ ${nf.format(discountedUnitPrice(row.unitPrice, row.discountPct))}`}</em>
                            )}
                          </>
                        ) : (
                          row.unitPrice
                        )}
                      </td>
                      {showRowDiscount && (
                        <td className="qd-r qd-num">{row.discountPct > 0 ? `${Math.round(row.discountPct)}%` : '-'}</td>
                      )}
                      <td className="qd-r qd-num qd-amt">
                        {isAmountBlank(row) ? (
                          '-'
                        ) : showRowDiscount && row.discountPct > 0 ? (
                          <>
                            <small>{`(정가 ${nf.format(row.price)})`}</small>
                            <b>{nf.format(row.offerPrice)}</b>
                          </>
                        ) : (
                          <b>{nf.format(row.offerPrice)}</b>
                        )}
                      </td>
                    </tr>
                  );
                })()
              )
            )}
            {renderRows.length === 0 && (
              <tr className="qd-empty">
                <td colSpan={colSpan}>항목이 없습니다.</td>
              </tr>
            )}
          </tbody>
        </table>

        {showTail && (
        <>
        <div className="qd-sumrow">
          {hasEnterprise && (
            <div className="qd-pay">
              <h3>{LABELS.payment}</h3>
              <p>
                <b>{SUPPLIER_PROFILE.bankName}</b> <span className="qd-num">{SUPPLIER_PROFILE.accountNo}</span>
              </p>
              <p>{`예금주 ${SUPPLIER_PROFILE.depositor}`}</p>
              <p>{SUPPLIER_PROFILE.paymentTerms}</p>
              <p>
                <a
                  href={meta.bizNoLink || SUPPLIER_PROFILE.bizNoLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pdf-target-link"
                >
                  사업자등록증
                </a>{' '}
                &nbsp;{' '}
                <a
                  href={meta.bankAccountLink || SUPPLIER_PROFILE.bankAccountLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pdf-target-link"
                >
                  통장사본
                </a>
              </p>
            </div>
          )}
          {onprem ? (
          <div className="qd-sm" data-testid="onprem-sum">
            {/* 정가 합계 표시(옵션, 기본 꺼짐): 일반 견적서와 같은 두 줄. 테넌트(연간)·협의 필요 행은 calculateQuote 가 이미 뺐다 */}
            {meta.showListPriceTotal === true && calculation.msrpSum > 0 && (
              <>
                <div className="qd-row" data-testid="onprem-list-total">
                  <span>정가 합계</span>
                  <b className="qd-num">{toKRW(calculation.msrpSum)}</b>
                </div>
                {calculation.discountAmount > 0 && (
                  <div className="qd-row qd-dc" data-testid="onprem-list-discount">
                    <span>{`${discountAmountLabel} (${Math.round(calculation.totalDiscountPct)}%)`}</span>
                    <b className="qd-num">-{toKRW(calculation.discountAmount)}</b>
                  </div>
                )}
              </>
            )}
            <div className="qd-row">
              <span>{`${onprem.summedNos.join(' + ')} 합계 (VAT 별도)`}</span>
              <b className="qd-num">{toKRW(onprem.supplyTotal)}</b>
            </div>
            <div className="qd-gt">
              <span>총계 (VAT 포함)</span>
              <span className="qd-num" data-testid="onprem-grand-total">{toKRW(onprem.grandTotal)}</span>
            </div>
            {/* 테넌트(연간)는 해마다 내는 비용이라 합계·총계·견적금액에 넣지 않고 여기에 따로 보인다 */}
            {onprem.hasAnnual && (
              <div className="qd-tp qd-op-annual" data-testid="onprem-annual">
                <span>연간 테넌트 사용료 (VAT 별도)</span>
                <b className="qd-nb qd-num">{`${toKRW(onprem.annualTotal)} / 매년`}</b>
              </div>
            )}
            {/* 견적금액(한글): 촘촘한 머리면 머리 아래 줄에, 아니면 총계 바로 아래 한 줄로 */}
            {headLayout !== 'compact' && (
            <p className="qd-op-words" data-testid="onprem-head-amount">
              {`${LABELS.quoteAmount}: 금 ${toKoreanAmountWords(onprem.grandTotal)} 원정 `}
              <span className="qd-nb qd-num">{`(${nf.format(Math.round(onprem.grandTotal))})`}</span>
              {' / VAT 포함'}
            </p>
            )}
            {onprem.hasNegotiable && <p className="qd-op-neg">협의 필요 항목은 합계에 넣지 않았습니다.</p>}
          </div>
          ) : (
          <div className="qd-sm">
            {isSubsidy ? (
              <>
                <div className="qd-row">
                  <span>정가 합계</span>
                  <b className="qd-num">{toKRW(calculation.msrpSum)}</b>
                </div>
                <div className="qd-row">
                  <span>{`${LABELS.tax} (${calculation.vatRate}%)`}</span>
                  <b className="qd-num">{toKRW(calculation.vat)}</b>
                </div>
                {showSubsidyLine && (
                  <div className="qd-row qd-dc">
                    <span>{`${discountAmountLabel} (${Math.round(calculation.subsidyRate)}%)`}</span>
                    <b className="qd-num">-{toKRW(calculation.subsidyAmount)}</b>
                  </div>
                )}
              </>
            ) : (
              <>
                {showDiscountLines && (
                  <>
                    <div className="qd-row">
                      <span>정가 합계</span>
                      <b className="qd-num">{toKRW(calculation.msrpSum)}</b>
                    </div>
                    <div className="qd-row qd-dc">
                      <span>{`${discountAmountLabel} (${Math.round(calculation.totalDiscountPct)}%)`}</span>
                      <b className="qd-num">-{toKRW(calculation.discountAmount)}</b>
                    </div>
                  </>
                )}
                <div className="qd-row">
                  <span>{LABELS.subtotal}</span>
                  <b className="qd-num">{toKRW(calculation.offerSum)}</b>
                </div>
                <div className="qd-row">
                  <span>{`${LABELS.tax} (${calculation.vatRate}%)`}</span>
                  <b className="qd-num">{toKRW(calculation.vat)}</b>
                </div>
                {showRoundingLine && (
                  <div className="qd-row qd-dc">
                    <span>단수 절사</span>
                    <b className="qd-num">-{toKRW(calculation.roundingCut)}</b>
                  </div>
                )}
              </>
            )}
            <div className="qd-gt">
              <span>{LABELS.grandTotal}</span>
              <span className="qd-num">{toKRW(calculation.grand)}</span>
            </div>
            <div className="qd-tp">
              <span>{LABELS.total}</span>
              <b className="qd-num">{toKRW(calculation.grand)}</b>
            </div>
          </div>
          )}
        </div>

        {meta.referenceNotes && meta.referenceNotes.length > 0 && (
          <div className="qd-notes">
            <h3>{LABELS.notes}</h3>
            {(() => {
              // 구축형 자리표시자({프로젝트명}·{연간유지보수비} 등)는 구축형 견적서에서만 바꾼다
              const noteVars = onprem ? buildOnpremNoteVars(meta, onprem.licenseSupply) : undefined;
              return meta.referenceNotes.map((note, i) => {
              // 초과 단가(600→800원)는 견적일 기준으로 렌더 때만 바꾼다. 저장 문구는 그대로, 인라인 태그 없이 평문.
              const displayNote = applyReferenceNoteOverage(renderReferenceNote(note, meta.customerName, noteVars), meta.quoteDate, undefined, noteTier);
              return (
                displayNote.trim() && (
                  <p key={i}>
                    <i className="qd-num">{i + 1}.</i>
                    <span>{displayNote}</span>
                  </p>
                )
              );
            });
            })()}
          </div>
        )}
        </>
        )}
      </div>

      {showTail && <QuoteFooterD kind={selectFooterKind(meta)} compact={footerCompact} />}
      {pageNo && <div className="qd-pageno">{`${pageNo.n} / ${pageNo.total}`}</div>}
    </div>
  );
};

/**
 * 여러 쪽 모드. 보이지 않는 "측정용 용지"(한 장짜리 전체)의 행 높이를 읽어 쪽을 나누고, 쪽마다 용지를 하나씩 그린다.
 * 측정용 용지에는 id 가 없고(중복 id 방지), 쪽 용지는 `.qd-page` 클래스로 찾는다(캡처 대상).
 * 쪽이 하나뿐이면 쪽 번호 없이 한 장 모드와 같은 모양이다.
 */
const PagedQuotePreview: React.FC<PreviewPanelProps> = props => {
  const { meta, calculation, categoryLabels, forExport } = props;
  const measurerRef = useRef<HTMLDivElement>(null);
  const model = getPreviewModel(meta, calculation, categoryLabels);
  const rows = useMemo(() => buildRenderRows(model, meta), [model, meta]);
  const [layout, setLayout] = useState<{ specs: PageSpec[]; rowCount: number } | null>(null);

  const measure = useCallback(() => {
    const paper = measurerRef.current?.querySelector<HTMLElement>('.qd-paper');
    if (!paper) return;
    const m = measureFlowPaper(paper);
    if (!m) return;
    const specs = paginate(m);
    setLayout(prev => {
      const same =
        prev &&
        prev.rowCount === m.rows.length &&
        prev.specs.length === specs.length &&
        prev.specs.every(
          (p, i) => p.start === specs[i].start && p.end === specs[i].end && p.carry === specs[i].carry && p.carryHead === specs[i].carryHead
        );
      return same ? prev : { specs, rowCount: m.rows.length };
    });
  }, []);

  // 내용이 바뀐 렌더 직후(그리기 전)에 다시 잰다. 글꼴 로드·행 높이 변화는 관찰자가 다시 알려 준다.
  useLayoutEffect(() => {
    measure();
  });
  useLayoutEffect(() => {
    const paper = measurerRef.current?.querySelector<HTMLElement>('.qd-paper');
    const table = paper?.querySelector('table.qd-items');
    if (!paper || !table) return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(paper);
    ro.observe(table);
    const fonts = document.fonts;
    const onFonts = () => measure();
    fonts?.addEventListener?.('loadingdone', onFonts);
    void fonts?.ready.then(onFonts);
    return () => {
      ro.disconnect();
      fonts?.removeEventListener?.('loadingdone', onFonts);
    };
  }, [measure]);

  // 측정이 끝나기 전·행 수가 어긋난 한 순간에는 한 장으로 그린다
  const specs: PageSpec[] =
    layout && layout.rowCount === rows.length ? layout.specs : [{ start: 0, end: rows.length, carry: null, carryHead: null }];
  const total = specs.length;

  return (
    <div className={`qd-pages${forExport ? '' : ' qd-pages-screen'}`}>
      <div ref={measurerRef} className="qd-measurer" aria-hidden="true">
        <QuotePaper {...props} />
      </div>
      {specs.map((spec, idx) => {
        const pageRows: RenderRow[] = rows.slice(spec.start, spec.end);
        if (spec.carry !== null) {
          const c = rows[spec.carry];
          const lead: RenderRow[] = [];
          if (c.type === 'cat') lead.push({ ...c, key: `${c.key}-cont-${idx}`, cont: true });
          // 구축형 인건비가 쪽을 넘으면 열 이름 행(등급·M/M·공급단가…)도 다시 둔다
          const h = spec.carryHead !== null ? rows[spec.carryHead] : null;
          if (h && h.type === 'laborHead') lead.push({ ...h, key: `${h.key}-cont-${idx}` });
          pageRows.unshift(...lead);
        }
        return (
          <QuotePaper
            key={idx}
            {...props}
            className="qd-page"
            rows={pageRows}
            head={idx === 0 ? 'full' : 'thin'}
            showTail={idx === total - 1}
            pageNo={total > 1 ? { n: idx + 1, total } : undefined}
          />
        );
      })}
    </div>
  );
};

/**
 * 견적서 출력물 (출력물은 이 디자인 하나다).
 * - 한 장 모드(기본): 용지 하나. 루트 id 는 `preview-panel` 이다 (이미지 저장이 이 id 를 캡처한다).
 * - 여러 쪽 모드(pageMode="paged"): 쪽 용지 여러 장. PDF 저장이 `.qd-page` 를 쪽마다 캡처한다.
 */
export const QuotePreviewD: React.FC<PreviewPanelProps> = props =>
  props.pageMode === 'paged' ? <PagedQuotePreview {...props} /> : <QuotePaper {...props} id="preview-panel" />;
