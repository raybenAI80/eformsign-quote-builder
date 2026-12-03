// Builds mock-b/c/d/e HTML from one shared sample (same data as analysis/real-preview.png).
// Run: node docs/design-mode/tools/build-mockups-v2.mjs
// Paper = 1123 x 1588 px (297mm width as in the app, A4 portrait aspect). Same px type scale as the app.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..');

// ---------------------------------------------------------------- shared data
const D = {
  quoteNo: 'FORCS-EFS-CB-202610231',
  date: '2026-10-23', dow: '금',
  due: '2026-11-23', dueDow: '월', validity: '견적일로부터 1개월',
  supplier: {
    name: '㈜포시에스', ceo: '박미경', bizNo: '108-81-85184',
    addr: '서울특별시 강남구 논현로 646', bldg: '(포시에스빌딩)',
    email: 'eformsign@forcs.com', tel: '02-6188-8400',
  },
  customer: { name: '(주)한빛물산', manager: '김민수 팀장', email: 'minsu.kim@hanbit.example', tel: '010-2345-6789' },
  sales: { name: '조병철', title: '프로', email: 'bcjo@forcs.com', mobile: '010-1234-5678', direct: '02-6188-8201' },
  pay: { bank: '신한은행', acct: '100-024-398749', holder: '주식회사 포시에스', terms: '세금계산서 발행 후 30일이내 현금 또는 카드결제' },
  links: {
    biz: 'https://drive.google.com/file/d/17KxcwiN-Fw5xjKmc6XP7TiSz5yQHUnWf/view?usp=sharing',
    bank: 'https://drive.google.com/file/d/1vZFvtIdzMLy9HbLQ10VLwEWkkH0EcpBn/view?usp=sharing',
  },
  sections: [
    { label: '문서', items: [
      { name: 'eformsign Enterprise', note: '기업용 무제한 서명, 카카오톡/문자(OTP) 인증, Open API 포함', qty: '2,000', unit: '800', disc: '-', offer: null, msrp: null, amt: '1,600,000' },
      { name: '추가 문서', note: '추가 제공 문서', qty: '100', unit: '800', disc: '100%', offer: '0', msrp: '80,000', amt: '0' },
    ] },
    { label: '프리미엄 서비스', items: [
      { name: '기본 문서 세팅(브랜딩 포함)', note: '초기 도입 컨설팅 제공', qty: '3', unit: '100,000', disc: '100%', offer: '0', msrp: '300,000', amt: '0' },
      { name: '사용자 교육(1시간)', note: '영업 담당자 집중 교육', qty: '1', unit: '200,000', disc: '100%', offer: '0', msrp: '200,000', amt: '0' },
    ] },
    { label: '추가 옵션', items: [
      { name: '카카오톡 브랜딩 (고객사 지정 카카오톡 채널로 발송)', note: '미 신청 시, eformsign 카카오톡 채널에서 발송', qty: '1', unit: '500,000', disc: '-', offer: null, msrp: null, amt: '500,000' },
    ] },
  ],
  sum: { msrp: '2,680,000', disc: '-580,000', discPct: '22%', supply: '2,100,000', vat: '210,000', grand: '2,310,000', cut: '-10,000', grandCut: '2,300,000', cutUnit: '십만원',
    sub: { pct: '70%', amt: '-1,876,000', vat: '268,000', grand: '1,072,000', cut: '-72,000', grandCut: '1,000,000' } },
  notes: [
    '본 견적은 『(주)한빛물산의 전자계약 플랫폼 eformsign 도입』에 한하여 적용되는 견적입니다.',
    '계약기간: 계약 시작일로 부터 1년입니다.',
    '문서 사용기한: 계약 시작일로부터 최대 2년까지 사용할 수 있습니다.',
    '문서 소진 시, 본 견적에 포함된 사항 외에 별도로 사용된 유료 옵션은 실제 사용량에 따라 일괄 청구됩니다.',
    '클라우드 서비스 업데이트에 따라 추가된 신규 기능은 전면 무상 제공 (일부 기능은 유상, 반영 전 공지)',
    'Trial 기간 동안 API 연동에 대한 기술지원 요청 발생 시, 유선 및 원격 지원',
    '본 계약은 상호 신뢰를 바탕으로 계약을 체결하며, 이에 대한 분쟁이 있을 경우 상관례에 따라 상호 협의에 의하여 분쟁을 해결합니다.',
    '기타 사항은 www.eformsign.com 이용약관에 따릅니다.',
  ],
  grandKr: '일금 이백삼십일만원정', grandKrCut: '일금 이백삼십만원정', grandKrSub: '일금 백칠만이천원정', grandKrSubCut: '일금 백만원정',
};

// ---------------------------------------------------------------- shared css/js
// 가이드 글꼴: 제목 Paperlogy(6 SemiBold / 8 ExtraBold), 본문 Pretendard Regular. 본문 안 강조(표 헤더·품목명)만 Pretendard SemiBold(600, 가이드 외 사용).
const FH = '"Paperlogy", "Pretendard", "Malgun Gothic", sans-serif';
const FB = '"Pretendard", "Malgun Gothic", sans-serif';
const FONT_CSS = `
@font-face{font-family:"Paperlogy";src:url("fonts/guide/Paperlogy-6SemiBold.woff2") format("woff2");font-weight:600;font-style:normal;font-display:block}
@font-face{font-family:"Paperlogy";src:url("fonts/guide/Paperlogy-8ExtraBold.woff2") format("woff2");font-weight:800;font-style:normal;font-display:block}
@font-face{font-family:"Pretendard";src:url("fonts/guide/Pretendard-Regular.woff2") format("woff2");font-weight:400;font-style:normal;font-display:block}
@font-face{font-family:"Pretendard";src:url("fonts/guide/Pretendard-SemiBold.woff2") format("woff2");font-weight:600;font-style:normal;font-display:block}
*{box-sizing:border-box;margin:0;padding:0}
html{background:#cccccc}
body{font-family:${FB};font-weight:400;color:#000;font-size:14px;font-synthesis:none;
  word-break:keep-all;overflow-wrap:break-word;line-break:strict;
  -webkit-print-color-adjust:exact;print-color-adjust:exact}
b,strong,h1,h2,h3{font-weight:inherit}
th{font-weight:600}
.nb{white-space:nowrap}
.num{font-variant-numeric:tabular-nums}
[hidden]{display:none!important}
img{display:block}
a{color:inherit}
.paper{width:1123px;height:1588px;margin:0 auto;background:#fff;position:relative;overflow:hidden}
.seal{display:inline-flex;flex:none;width:48px;height:48px;border:2px solid #C62828;border-radius:50%;color:#C62828;font-size:9px;font-weight:400;align-items:center;justify-content:center;text-align:center;line-height:1.2;transform:rotate(-5deg)}
.empty-row td{text-align:center;padding:28px 0;color:#555555;font-size:14px;height:auto!important;font-weight:400}
.seal-omitted{font-size:12px;font-weight:400;color:#555555;white-space:nowrap}
`;

// Query toggles for states that the default sample does not show (모두 선택 사항, 조합 가능):
//   ?seal=stamped|omitted|hidden  ?rounding=1  ?branding=public  ?discount=0  ?sector=subsidy  ?ent=0  ?items=0  ?rich=1
const JS = `
(function(){var q=new URLSearchParams(location.search);
function all(s){return document.querySelectorAll(s)}
var sub=q.get('sector')==='subsidy',nd=q.get('discount')==='0'||sub,rd=q.get('rounding')==='1',pub=q.get('branding')==='public',ent=q.get('ent')!=='0',seal=q.get('seal');
if(seal)all('[data-seal-show]').forEach(function(e){e.hidden=e.getAttribute('data-seal-show')!==seal});
if(q.get('items')==='0')all('[data-items] tr').forEach(function(e){e.hidden=!e.classList.contains('empty-row')});
if(q.get('rich')==='1'){var nt=document.querySelector('td.nm span, .nt');if(nt)nt.innerHTML='기업용 무제한 서명, <span style="color:#C62828;display:inline">카카오톡/문자(OTP) 인증</span>, Open API 포함<br>두 번째 줄 비고(서식 있는 비고 예시)'}
if(pub){all('[data-pub]').forEach(function(e){e.hidden=false});all('.ai-i').forEach(function(e){e.hidden=true})}
if(nd){all('.xd').forEach(function(e){e.hidden=true});all('[data-cs]').forEach(function(e){e.setAttribute('colspan',String(+e.getAttribute('data-cs')-1))})}
all('[data-row]').forEach(function(e){var r=e.getAttribute('data-row'),h=false;
if(r==='msrp')h=nd&&!sub;else if(r==='disc')h=nd;else if(r==='supply')h=sub;else if(r==='sub')h=!sub;else if(r==='round')h=!rd;e.hidden=h});
if(sub)all('.amt:not(.k)').forEach(function(e){e.classList.add('k')});
if(!ent)all('.pay-blk').forEach(function(e){e.hidden=true});
var key=(sub?'s':'')+(rd?'r':'');
if(key)all('[data-vs],[data-vr],[data-vsr]').forEach(function(e){var v=e.getAttribute('data-v'+key);if(v===null&&key==='sr')v=e.getAttribute('data-vs');if(v!==null)e.textContent=v});
})();
`;

const sealSpans = (def) => ['stamped', 'omitted', 'hidden'].map((m) => {
  const hid = m === def ? '' : ' hidden';
  if (m === 'stamped') return `<span class="seal" data-seal-show="stamped"${hid}>주식회사<br>포시에스<br>인</span>`;
  if (m === 'omitted') return `<span class="seal-omitted" data-seal-show="omitted"${hid}>(직인 생략)</span>`;
  return `<span data-seal-show="hidden"${hid}></span>`;
}).join('');

const EMPTY = (n) => `<tr class="empty-row" hidden><td colspan="${n}" data-cs="${n}">항목이 없습니다.</td></tr>`;
const linkA = (cls, href, text) => `<a class="pdf-target-link ${cls}" href="${href}">${text}</a>`;
const roundingText = `단수 절사 (${D.sum.cutUnit} 단위)`;
const subLabel = `지원 금액 (${D.sum.sub.pct})`;
// Value-swap attributes read by JS: data-vr (rounding), data-vs (subsidy), data-vsr (both).
const GT = () => ` data-vr="${D.sum.grandCut}원" data-vs="${D.sum.sub.grand}원" data-vsr="${D.sum.sub.grandCut}원"`;
const VAT = () => ` data-vs="${D.sum.sub.vat}원"`;
const CUT = () => ` data-vsr="${D.sum.sub.cut}원"`;
const KR = () => ` data-vr="${D.grandKrCut}" data-vs="${D.grandKrSub}" data-vsr="${D.grandKrSubCut}"`;
const PAR = () => ` data-vr="(₩${D.sum.grandCut}, 부가세 포함)" data-vs="(₩${D.sum.sub.grand}, 부가세 포함)" data-vsr="(₩${D.sum.sub.grandCut}, 부가세 포함)"`;
const page = (title, headExtra, css, body, comment) => `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=1123">
<title>${title}</title>
${comment}
<style>${FONT_CSS}${css}</style></head><body>
${body}
<script>${JS}</script></body></html>
`;

const logoNote = `로고(변형 없음, 비율 유지 크기 조정만):
  eformsign = assets/eformsign-logo-*.png  (이폼사인 디자인 가이드 팩 assets/brand/ 공식 파일 복사)
  FORCS     = assets/forcs-ci-en-original.png (가이드 팩 assets/brand/) · assets/forcs-korean-logo.png (앱 public/)
  앱 public/eformsign-logo.png(assets/에 사본 있음, 시안 미사용)는 청록 #10B1A4 로 가이드 공식 로고와 색이 다르다.
  상태 토글(검증용): ?seal=stamped|omitted|hidden  ?rounding=1  ?branding=public  ?discount=0  ?sector=subsidy  ?ent=0  ?items=0(빈 목록)  ?rich=1(서식 있는 2줄 비고)`;

// ================================================================ B  excel grid
function buildB() {
  const rowsHtml = D.sections.map((s) => s.items.map((it, i) => `
   <tr>${i === 0 ? `<th class="sec" rowspan="${s.items.length}">${s.label}</th>` : ''}
    <td class="nm"><b>${it.name}</b><span>${it.note}</span></td>
    <td class="r num">${it.qty}</td>
    <td class="r num">${it.unit}${it.offer !== null ? `<em class="xd">→ ${it.offer}</em>` : ''}</td>
    <td class="c num xd">${it.disc}</td>
    <td class="r num amt">${it.msrp ? `<small class="xd">(정가 ${it.msrp})</small>` : ''}<b${it.msrp ? ` data-vs="${it.msrp}"` : ''}>${it.amt}</b></td></tr>`).join('')).join('');
  const css = `
:root{--g:#7a7a7a;--hd:#CCCCCC;--lb:#F4F4F4;--y:#FED63F}
.paper{padding:30px 36px}
table{border-collapse:collapse;table-layout:fixed;width:100%}
th,td{border:1px solid var(--g);padding:5px 9px;font-size:13px;line-height:1.35;vertical-align:middle;text-align:left}
th{background:var(--lb);font-weight:600}
th.gh,th.sec,.notes th.hd{font-family:${FH};font-weight:600}
.hd th,th.hd{background:var(--hd)}
.stack>table{margin-top:-1px}
.c{text-align:center}.r{text-align:right}
.head td{padding:0 12px;height:100px}
.head .t{text-align:center}
.head h1{display:inline-flex;align-items:center;gap:8px;font-family:${FH};font-size:34px;font-weight:800;white-space:nowrap}
.head h1 img{height:32px;width:auto}
.head .lg1{width:150px}.head .lg2{width:126px;margin-left:auto}
.meta td,.meta th{height:34px;font-size:14px}
.meta td{font-weight:400}
.meta .yel{background:var(--y);font-family:${FH};font-size:17px;font-weight:800;text-align:right}
.meta small,.p small{font-weight:400;color:#555}
.p th{background:var(--lb)}
.p .gh{height:30px}
.bot.p>table tr+tr{height:30px}
.bot.p>table+table tr+tr{height:43.5px}
.p td{font-weight:400}
.p .gh{background:var(--hd);text-align:center;font-size:14px;font-family:${FH};font-weight:600}
.sales th{text-align:center;background:var(--hd)}
.sales td{text-align:center;font-weight:400;font-size:14px}
.items thead th{background:var(--hd);text-align:center;height:32px}
.items td.nm b{display:block;font-size:14px;font-weight:600}
.items td.nm span{display:block;font-size:12px;color:#555;margin-top:2px}
.items td{font-size:14px;font-weight:400;height:64px}
.items td em{display:block;font-style:normal;font-size:11px;color:#555;font-weight:400}
.items td.amt small{display:block;font-size:11px;color:#555;font-weight:400}
.items td.amt b{font-size:14px;font-weight:400}
.items th.sec{background:var(--lb);text-align:center;font-size:13px}
.bot{display:flex;gap:0;margin-top:-1px}
.bot>table{width:50%}
.bot.b2>table.pay{width:56%}.bot.b2>table.sm{width:44%}
.bot .pay td{font-weight:400}
.bot .sm th{background:var(--lb);font-weight:600}
.bot .sm td{text-align:right;font-weight:400;font-size:14px}
.bot .sm .red th,.bot .sm .red td{background:#fff}
.bot .sm .gt th{background:var(--y);font-size:17px;font-family:${FH};font-weight:800}
.bot .sm .gt td{background:var(--y);font-family:${FH};font-size:20px;font-weight:800}
.bot .pay .tp th,.bot .pay .tp td{background:var(--y);font-size:15px;font-family:${FH};font-weight:800}
.bot .pay .tp td{font-size:18px;font-weight:800}
.notes th.hd{text-align:left}
.notes td{font-size:13px;height:32px}
.notes td.no{width:52px;text-align:center;font-weight:400;color:#555}
.foot td{padding:8px 12px;vertical-align:middle}
.foot .bd{width:392px}.foot .bd img{width:372px;height:auto}
.foot .st img{width:100%;height:auto}
.foot small{display:block;font-size:11px;color:#555;margin-bottom:4px;font-weight:400}
.seal-cell{display:flex;align-items:center;justify-content:space-between}
.pdf-target-link{font-weight:400;text-decoration:underline}
`;
  const body = `
<div class="paper" id="preview-panel"><div class="stack">
 <table class="head"><colgroup><col style="width:240px"><col><col style="width:240px"></colgroup>
  <tr><td><img class="lg1" src="assets/eformsign-logo-original.png" alt="eformsign 로고"></td>
  <td class="t"><h1><span data-pub hidden>공공용 </span>이폼사인 <img class="ai-i" src="assets/ai-icon.png" alt="AI"> 견적서</h1></td>
  <td><img class="lg2" src="assets/forcs-ci-en-original.png" alt="FORCS 로고"></td></tr></table>
 <table class="meta"><colgroup><col style="width:130px"><col><col style="width:130px"><col style="width:330px"></colgroup>
  <tr><th>견적번호</th><td class="num">${D.quoteNo}</td><th>견적일</th><td class="num"><span class="nb">${D.date}</span> <small>(${D.dow})</small></td></tr>
  <tr><th>견적 기한</th><td class="num"><span class="nb">${D.due}</span> <small>(${D.dueDow})</small> <small>(${D.validity})</small></td><th>총 결제 금액</th><td class="yel num"${GT()}>${D.sum.grand}원</td></tr></table>
 <div class="bot p">
  <table><colgroup><col style="width:118px"><col></colgroup>
   <tr><th class="gh" colspan="2">공급사</th></tr>
   <tr><th>상호</th><td>${D.supplier.name}</td></tr>
   <tr><th>대표이사</th><td><div class="seal-cell"><span>${D.supplier.ceo}</span>${sealSpans('omitted')}</div></td></tr>
   <tr><th>사업자등록번호</th><td class="num">${D.supplier.bizNo}</td></tr>
   <tr><th>주소</th><td>${D.supplier.addr} ${D.supplier.bldg}</td></tr>
   <tr><th>이메일</th><td>${D.supplier.email}</td></tr>
   <tr><th>전화</th><td class="num">${D.supplier.tel}</td></tr></table>
  <table style="margin-left:-1px"><colgroup><col style="width:118px"><col></colgroup>
   <tr><th class="gh" colspan="2">고객사</th></tr>
   <tr><th>고객사명</th><td>${D.customer.name}</td></tr>
   <tr><th>담당자</th><td>${D.customer.manager}</td></tr>
   <tr><th>이메일</th><td>${D.customer.email}</td></tr>
   <tr><th>연락처</th><td class="num">${D.customer.tel}</td></tr>
</table></div>
 <table class="sales"><colgroup><col style="width:14%"><col style="width:12%"><col style="width:28%"><col style="width:23%"><col style="width:23%"></colgroup>
  <tr><th class="gh" colspan="5" style="text-align:left">영업 담당자</th></tr>
  <tr><th>이름</th><th>직책</th><th>이메일</th><th>휴대전화</th><th>직통</th></tr>
  <tr><td>${D.sales.name}</td><td>${D.sales.title}</td><td>${D.sales.email}</td><td class="num">${D.sales.mobile}</td><td class="num">${D.sales.direct}</td></tr></table>
 <table class="items"><colgroup><col style="width:116px"><col><col style="width:84px"><col style="width:132px"><col class="xd" style="width:84px"><col style="width:176px"></colgroup>
  <thead><tr><th>구분</th><th>항목</th><th>수량(건)</th><th>단가(원)</th><th class="xd">할인율</th><th>금액(원)</th></tr></thead>
  <tbody data-items>${rowsHtml}${EMPTY(6)}</tbody></table>
 <div class="bot b2">
  <table class="pay"><colgroup><col style="width:112px"><col></colgroup>
   <tr class="pay-blk"><th class="gh" colspan="2" style="background:var(--hd);text-align:center">결제 정보</th></tr>
   <tr class="pay-blk"><th>은행</th><td>${D.pay.bank}</td></tr>
   <tr class="pay-blk"><th>계좌번호</th><td class="num">${D.pay.acct}</td></tr>
   <tr class="pay-blk"><th>예금주</th><td>${D.pay.holder}</td></tr>
   <tr class="pay-blk"><th>대금지불조건</th><td style="font-size:12px">${D.pay.terms}</td></tr>
   <tr class="pay-blk"><th>첨부</th><td>${linkA('', D.links.biz, '사업자등록증')} &nbsp; ${linkA('', D.links.bank, '통장사본')}</td></tr>
   <tr class="tp"><th>총 결제 금액</th><td class="num"${GT()}>${D.sum.grand}원</td></tr></table>
  <table class="sm" style="margin-left:-1px"><colgroup><col style="width:160px"><col></colgroup>
   <tr><th colspan="2" style="background:var(--hd);text-align:center">금액 요약</th></tr>
   <tr data-row="msrp"><th>정가 합계</th><td class="num">${D.sum.msrp}원</td></tr>
   <tr class="red" data-row="disc"><th>할인 금액 (${D.sum.discPct})</th><td class="num">${D.sum.disc}원</td></tr>
   <tr data-row="supply"><th>공급가액</th><td class="num">${D.sum.supply}원</td></tr>
   <tr data-row="vat"><th>부가세 (10%)</th><td class="num"${VAT()}>${D.sum.vat}원</td></tr>
   <tr data-row="sub" hidden><th>${subLabel}</th><td class="num">${D.sum.sub.amt}원</td></tr>
   <tr data-row="round" hidden><th>${roundingText}</th><td class="num"${CUT()}>${D.sum.cut}원</td></tr>
   <tr class="gt"><th>합계</th><td class="num"${GT()}>${D.sum.grand}원</td></tr></table></div>
 <table class="notes"><colgroup><col style="width:52px"><col></colgroup>
  <tr><th class="hd" colspan="2">참고사항</th></tr>
  ${D.notes.map((n, i) => `<tr><td class="no num">${i + 1}</td><td>${n}</td></tr>`).join('')}</table>
 <table class="foot"><colgroup><col style="width:392px"><col></colgroup>
  <tr><td class="bd"><small>인증</small><img src="assets/badges-logo.png" alt="인증 마크"></td>
  <td class="st"><img src="assets/forcs-strengths.png" alt="FORCS 강점 - 31년 업력, 100% 자체 기술력, 시장 점유율 1위, 글로벌 진출, IPO 상장, 50여 개 수상"></td></tr></table>
</div></div>`;
  const comment = `<!-- 시안 B 엑셀 격자형: 격자, 회색 헤더(#CCCCCC·#F4F4F4), 노란 합계(가이드 서브컬러 Yellow #FED63F, 면적 약 3%).
  마케팅: promo-full.png 제외, 인증 마크 축소(372px) 유지, FORCS 강점 배너는 하단 격자 셀 안에 축소(약 640px) 포함.
${logoNote} -->`;
  return page('시안 B 엑셀 격자형', '', css, body, comment);
}

// ================================================================ C  traditional form
function buildC() {
  const itemRows = D.sections.map((s) => `
   <tr class="cat"><td colspan="5" data-cs="5">${s.label}</td></tr>` + s.items.map((it) => `
   <tr><td class="nm"><b>${it.name}</b><span>${it.note}</span></td>
    <td class="r num">${it.qty}</td>
    <td class="r num">${it.unit}${it.offer !== null ? `<em class="xd">→ ${it.offer}</em>` : ''}</td>
    <td class="c num xd">${it.disc}</td>
    <td class="r num amt">${it.msrp ? `<small class="xd">(정가 ${it.msrp})</small>` : ''}<b${it.msrp ? ` data-vs="${it.msrp}"` : ''}>${it.amt}</b></td></tr>`).join('')).join('');
  const css = `
:root{--k:#000;--g:#555555;--l:#CCCCCC;--bg:#F4F4F4}
.paper{padding:34px 40px}
.frame{border:5px double var(--k);height:100%;padding:26px 30px 0;display:flex;flex-direction:column}
.top{display:flex;justify-content:space-between;align-items:center;height:40px}
.top .e{width:132px}.top .f{width:108px}
.ttl{text-align:center;margin:8px 0 12px}
.ttl h1{display:inline-flex;align-items:center;gap:10px;font-family:${FH};font-size:42px;font-weight:800;white-space:nowrap;padding:4px 54px;border-top:3px solid var(--k);border-bottom:3px solid var(--k)}
.ttl h1 img{height:36px;width:auto}
table{border-collapse:collapse;table-layout:fixed;width:100%}
th,td{border:1px solid var(--k);padding:5px 10px;font-size:13px;line-height:1.4;vertical-align:middle;text-align:left}
th{background:var(--bg);font-weight:600}
.meta th,.meta td{height:32px;font-size:14px}.meta td{font-weight:400}.meta small{font-weight:400;color:var(--g)}
.two{display:flex;gap:16px;margin-top:14px;align-items:stretch}
.two>div{flex:1;display:flex;flex-direction:column;gap:12px}
.bar{background:var(--k);color:#fff;font-family:${FH};font-weight:600;font-size:14px;padding:6px 10px;text-align:center}
.rcv td.big{font-size:22px;font-weight:400;height:50px}
.rcv td.big em{font-style:normal;font-size:15px;font-weight:400;margin-left:6px}
.rcv td{font-weight:400}
.rcv p{padding:9px 10px;font-size:13px;border:1px solid var(--k);border-top:0}
.amtbox{display:flex;border:2px solid var(--k)}
.amtbox .lb{background:var(--bg);width:112px;display:flex;align-items:center;justify-content:center;font-weight:600;font-size:14px;border-right:1px solid var(--k);padding:14px 6px}
.amtbox .v{flex:1;padding:10px 14px;display:flex;flex-direction:column;justify-content:center}
.amtbox .v b{font-family:${FH};font-size:22px;font-weight:800;white-space:nowrap}
.amtbox .v span{font-size:13px;color:var(--g);margin-top:3px;font-weight:400}
.sup td{font-weight:400}
.sup th,.sup td{height:36px}
.sup tr.sp th,.sup tr.sp td{height:56px}
.sup .ceo{display:flex;justify-content:space-between;align-items:center}
.items{margin-top:14px}
.items th{background:var(--bg);text-align:center;height:32px;font-size:13px}
.items td{font-size:14px;font-weight:400;height:50px}
.items td.nm b{display:block;font-size:14px;font-weight:600}
.items td.nm span{display:block;font-size:12px;color:var(--g);margin-top:2px;font-weight:400}
.items td em{display:block;font-style:normal;font-size:11px;color:var(--g)}
.items td.amt small{display:block;font-size:11px;color:var(--g);font-weight:400}
.items tr.cat td{height:28px;background:var(--bg);font-family:${FH};font-weight:600;font-size:13px;padding:4px 10px}
.c{text-align:center}.r{text-align:right}
.low{display:flex;gap:16px;margin-top:14px;align-items:flex-start}
.low .pay{flex:1}.low .sm{width:470px}
.pay td{font-weight:400;font-size:13px;height:30px}
.sm th{font-size:13px;height:30px}
.sm td{text-align:right;font-weight:400;font-size:14px}
.sm tr.gt th,.sm tr.gt td{background:var(--k);color:#fff;font-family:${FH};font-size:17px;font-weight:800;height:42px}
.sm tr.dc td,.sm tr.dc th{color:#000}
.sm td.tpv{font-family:${FH};font-weight:800}
.notes{margin-top:14px}
.notes th{text-align:left;background:var(--bg)}
.notes td{font-size:13px;height:28px}
.notes td.no{width:44px;text-align:center;font-weight:400;color:var(--g)}
.bottom{margin-top:auto;padding:10px 0 12px;display:flex;align-items:center;justify-content:space-between;border-top:1px solid var(--l)}
.bottom img{width:280px;height:auto}
.bottom span{font-size:12px;color:var(--g)}
.pdf-target-link{font-weight:400;text-decoration:underline}
`;
  const body = `
<div class="paper" id="preview-panel"><div class="frame">
 <div class="top"><img class="e" src="assets/eformsign-logo-original.png" alt="eformsign 로고"><img class="f" src="assets/forcs-korean-logo.png" alt="포시에스 로고"></div>
 <div class="ttl"><h1><span data-pub hidden>공공용 </span>이폼사인 <img class="ai-i" src="assets/ai-icon.png" alt="AI"> 견적서</h1></div>
 <table class="meta"><colgroup><col style="width:112px"><col style="width:200px"><col style="width:112px"><col><col style="width:112px"><col style="width:180px"></colgroup>
  <tr><th>견적번호</th><td class="num" colspan="1" style="font-size:12.5px">${D.quoteNo}</td><th>견적일</th><td class="num"><span class="nb">${D.date}</span> <small>(${D.dow})</small></td><th>견적 기한</th><td class="num"><span class="nb">${D.due}</span> <small>(${D.dueDow})</small></td></tr>
  <tr><td colspan="6" style="font-size:12px;color:var(--g);height:26px;border-top:0">견적 기한은 ${D.validity}입니다.</td></tr></table>
 <div class="two">
  <div class="rcv">
   <div>
    <div class="bar">수신 (고객사)</div>
    <table class="rcv">
     <tr><td class="big" colspan="2">${D.customer.name}<em>귀하</em></td></tr>
     <tr><th>담당자</th><td>${D.customer.manager}</td></tr>
     <tr><th>이메일</th><td>${D.customer.email}</td></tr>
     <tr><th>연락처</th><td class="num">${D.customer.tel}</td></tr></table>
    <p>아래와 같이 견적합니다.</p>
   </div>
   <div class="amtbox"><div class="lb">합계금액</div><div class="v"><b${KR()}>${D.grandKr}</b><span class="num"${PAR()}>(₩${D.sum.grand}, 부가세 포함)</span></div></div>
   <div class="pay-blk">
    <div class="bar">결제 정보</div>
    <table class="pay">
     <tr><th>은행·계좌</th><td>${D.pay.bank} <span class="num">${D.pay.acct}</span></td></tr>
     <tr><th>예금주</th><td>${D.pay.holder}</td></tr>
     <tr><th>대금지불조건</th><td style="font-size:12px">${D.pay.terms}</td></tr>
     <tr><th>첨부</th><td>${linkA('', D.links.biz, '사업자등록증')} &nbsp; ${linkA('', D.links.bank, '통장사본')}</td></tr></table>
   </div>
  </div>
  <div>
   <div>
    <div class="bar">공급자</div>
    <table class="sup">
     <tr><th>상호</th><td>${D.supplier.name}</td></tr>
     <tr class="sp"><th>대표이사</th><td><div class="ceo"><span>${D.supplier.ceo}</span>${sealSpans('stamped')}</div></td></tr>
     <tr><th>사업자등록번호</th><td class="num">${D.supplier.bizNo}</td></tr>
     <!-- 업태·종목: 앱에 필드 없음, 채택 시 데이터 추가 필요 -->
     <tr><th>주소</th><td>${D.supplier.addr} ${D.supplier.bldg}</td></tr>
     <tr><th>전화</th><td class="num">${D.supplier.tel}</td></tr>
     <tr><th>이메일</th><td>${D.supplier.email}</td></tr></table>
   </div>
   <div>
    <div class="bar">영업 담당자</div>
    <table class="sup">
     <tr><th>이름·직책</th><td>${D.sales.name} ${D.sales.title}</td></tr>
     <tr><th>이메일</th><td>${D.sales.email}</td></tr>
     <tr><th>휴대전화</th><td class="num">${D.sales.mobile}</td></tr>
     <tr><th>직통</th><td class="num">${D.sales.direct}</td></tr></table>
   </div>
  </div>
 </div>
 <table class="items"><colgroup><col><col style="width:84px"><col style="width:132px"><col class="xd" style="width:84px"><col style="width:176px"></colgroup>
  <thead><tr><th>항목</th><th>수량(건)</th><th>단가(원)</th><th class="xd">할인율</th><th>금액(원)</th></tr></thead>
  <tbody data-items>${itemRows}${EMPTY(5)}</tbody></table>
 <div class="low">
  <table class="notes" style="margin-top:0"><colgroup><col style="width:44px"><col></colgroup>
   <tr><th colspan="2">참고사항</th></tr>
   ${D.notes.map((n, i) => `<tr><td class="no num">${i + 1}</td><td>${n}</td></tr>`).join('')}</table>
  <table class="sm"><colgroup><col style="width:150px"><col></colgroup>
   <tr data-row="msrp"><th>정가 합계</th><td class="num">${D.sum.msrp}원</td></tr>
   <tr class="dc" data-row="disc"><th>할인 금액 (${D.sum.discPct})</th><td class="num">${D.sum.disc}원</td></tr>
   <tr data-row="supply"><th>공급가액</th><td class="num">${D.sum.supply}원</td></tr>
   <tr data-row="vat"><th>부가세 (10%)</th><td class="num"${VAT()}>${D.sum.vat}원</td></tr>
   <tr data-row="sub" hidden><th>${subLabel}</th><td class="num">${D.sum.sub.amt}원</td></tr>
   <tr data-row="round" hidden><th>${roundingText}</th><td class="num"${CUT()}>${D.sum.cut}원</td></tr>
   <tr class="gt"><th>합계</th><td class="num"${GT()}>${D.sum.grand}원</td></tr>
   <tr><th>총 결제 금액</th><td class="num tpv"${GT()}>${D.sum.grand}원</td></tr></table>
 </div>
 <div class="bottom"><img src="assets/badges-logo.png" alt="인증 마크"><span>${D.supplier.name} · ${D.supplier.bizNo}</span></div>
</div></div>`;
  const comment = `<!-- 시안 C 전통 기업 양식: 공급자 표, 직인, 일금 ○○원정, 이중선 테두리.
  자간·세로쓰기 없음(공급자·수신 라벨은 가로 막대 헤더). 제목은 이중 선(상하 3px) 틀로 격식 표현.
  직인: 기본값을 시안 정체성에 맞춰 stamped 로 둠(앱 기본은 omitted). ?seal=omitted 로 앱 기본 상태 확인.
  업태·종목: 앱에 필드 없음, 채택 시 데이터 추가 필요(시안에는 표시하지 않음).
  한글 금액: 앱에 변환 함수 없음, 채택 시 koreanAmount 유틸 필요.
  마케팅: promo-full.png·FORCS 강점 배너 제외, 인증 마크는 하단 한 줄(330px).
${logoNote} -->`;
  return page('시안 C 전통 기업 양식', '', css, body, comment);
}

// ================================================================ D  calm business (navy)
function buildD() {
  const rows = D.sections.map((s) => `
   <tr class="cat"><td colspan="5" data-cs="5">${s.label}</td></tr>` + s.items.map((it) => `
   <tr><td class="nm"><b>${it.name}</b><span>${it.note}</span></td>
    <td class="r num">${it.qty}</td>
    <td class="r num">${it.unit}${it.offer !== null ? `<em class="xd">→ ${it.offer}</em>` : ''}</td>
    <td class="r num xd">${it.disc}</td>
    <td class="r num amt">${it.msrp ? `<small class="xd">(정가 ${it.msrp})</small>` : ''}<b${it.msrp ? ` data-vs="${it.msrp}"` : ''}>${it.amt}</b></td></tr>`).join('')).join('');
  const css = `
:root{--n:#0B3C66;--ink:#1a1a1a;--g:#555555;--l:#CCCCCC;--bg:#F4F4F4}
.paper{padding:44px 52px 0;display:flex;flex-direction:column}
.logos{display:flex;justify-content:space-between;align-items:center}
.logos .e{width:150px}.logos .f{width:110px}
.titlebar{display:flex;justify-content:space-between;align-items:flex-end;margin-top:22px;padding-bottom:14px;border-bottom:2px solid var(--n)}
h1{display:inline-flex;align-items:center;gap:10px;font-family:${FH};font-size:32px;font-weight:800;color:var(--n);white-space:nowrap}
h1 img{height:34px;width:auto}
.mt{display:grid;grid-template-columns:auto auto auto;gap:4px 28px;text-align:right}
.mt .k{font-size:12px;color:var(--g);font-weight:600}
.mt .v{font-size:15px;font-weight:400;color:var(--ink);white-space:nowrap}
.mt .v small{font-size:12px;font-weight:400;color:var(--g)}
.three{display:grid;grid-template-columns:1.1fr 1fr 1fr;align-items:start;gap:0;margin-top:22px;border-bottom:1px solid var(--l)}
.three>div{padding:2px 22px 18px 0}
.three>div+div{padding-left:22px;border-left:1px solid var(--l)}
.three h3{font-family:${FH};font-size:12px;font-weight:600;color:var(--n);margin-bottom:8px}
.three p{font-size:13px;line-height:1.65;color:var(--ink)}
.three p.nm{font-size:17px;font-weight:400;margin-bottom:2px}
.three p small{color:var(--g);font-size:12px;font-weight:400}
.ceo{display:flex;align-items:center;gap:10px;margin-top:6px}
.ceo>span:first-child{font-weight:400}
table{border-collapse:collapse;table-layout:fixed;width:100%}
.items{margin-top:24px}
.items th{text-align:right;font-size:12px;font-weight:600;color:var(--n);padding:7px 8px;border-bottom:2px solid var(--n)}
.items th:first-child{text-align:left;padding-left:0}
.items td{padding:10px 8px;border-bottom:1px solid var(--l);vertical-align:top;font-size:14px;font-weight:400}
.items td:first-child{padding-left:0}
.items td.nm b{display:block;font-size:14px;font-weight:600;color:var(--ink)}
.items td.nm span{display:block;font-size:12.5px;font-weight:400;color:var(--g);margin-top:3px}
.items td em{display:block;font-style:normal;font-size:11px;color:var(--n)}
.items td.amt small{display:block;font-size:11px;color:var(--g);font-weight:400}
.items td.amt b{font-size:14px;font-weight:400;color:var(--ink)}
.items tr.cat td{padding:14px 0 6px;font-family:${FH};font-size:13px;font-weight:600;color:var(--n);border-bottom:1px solid var(--n)}
.r{text-align:right}
.sumrow{display:flex;gap:40px;margin-top:22px;align-items:flex-start}
.pay{flex:1;border:1px solid var(--l);padding:14px 18px}
.pay h3{font-family:${FH};font-size:12px;font-weight:600;color:var(--n);margin-bottom:8px}
.pay p{font-size:13px;line-height:1.7}
.pay p b{font-weight:400}
.pdf-target-link{font-weight:400;text-decoration:underline;color:var(--n)}
.sm{width:470px;margin-left:auto}
.sm .row{display:flex;justify-content:space-between;padding:8px 0;font-size:14px;border-bottom:1px solid var(--l)}
.sm .row span:first-child{color:var(--g);font-weight:400}
.sm .row b{font-weight:400}
.sm .dc span:first-child,.sm .dc b{color:var(--n)}
.sm .gt{font-family:${FH};display:flex;justify-content:space-between;align-items:center;background:var(--n);color:#fff;padding:14px 16px;margin-top:10px}
.sm .gt span:first-child{font-size:16px;font-weight:800}.sm .gt span:last-child{font-size:22px;font-weight:800;white-space:nowrap}
.sm .tp{display:flex;justify-content:space-between;padding:10px 0 0;font-size:13px;color:var(--g);font-weight:400}
.sm .tp b{color:var(--ink);font-weight:400}
.notes{margin-top:22px;border-top:2px solid var(--n);padding-top:10px}
.notes h3{font-family:${FH};font-size:12px;font-weight:600;color:var(--n);margin-bottom:6px}
.notes p{display:flex;gap:10px;font-size:13px;line-height:1.7;margin-bottom:2px}
.notes p i{font-style:normal;font-weight:400;color:var(--g);flex:none;width:18px}
.foot{margin-top:auto;padding:14px 0 26px;display:flex;align-items:center;gap:26px;border-top:1px solid var(--l)}
.foot .bd{width:270px;height:auto;flex:none}
.foot .st{width:560px;height:auto;margin-left:auto}
`;
  const body = `
<div class="paper" id="preview-panel">
 <div class="logos"><img class="e" src="assets/eformsign-logo-blue.png" alt="eformsign 로고"><img class="f" src="assets/forcs-ci-en-original.png" alt="FORCS 로고"></div>
 <div class="titlebar"><h1><span data-pub hidden>공공용 </span>이폼사인 <img class="ai-i" src="assets/ai-icon.png" alt="AI"> 견적서</h1>
  <div class="mt"><span class="k">견적번호</span><span class="k">견적일</span><span class="k">견적 기한 <span style="font-weight:400">(${D.validity})</span></span>
   <span class="v num">${D.quoteNo}</span><span class="v num"><span class="nb">${D.date}</span> <small>(${D.dow})</small></span><span class="v num"><span class="nb">${D.due}</span> <small>(${D.dueDow})</small></span></div></div>
 <div class="three">
  <div><h3>공급사</h3><p class="nm">${D.supplier.name}</p><p>${D.supplier.addr} ${D.supplier.bldg}</p><p>사업자등록번호 <span class="nb num">${D.supplier.bizNo}</span></p><p>${D.supplier.email} · <span class="nb num">${D.supplier.tel}</span></p>
   <div class="ceo"><span class="nb">대표이사 ${D.supplier.ceo}</span>${sealSpans('omitted')}</div></div>
  <div><h3>고객사</h3><p class="nm">${D.customer.name}</p><p>${D.customer.manager}</p><p>${D.customer.email}</p><p class="num">${D.customer.tel}</p></div>
  <div><h3>영업 담당자</h3><p class="nm">${D.sales.name} <small>${D.sales.title}</small></p><p>${D.sales.email}</p><p class="num">휴대전화 ${D.sales.mobile}</p><p class="num">직통 ${D.sales.direct}</p></div>
 </div>
 <table class="items"><colgroup><col><col style="width:90px"><col style="width:130px"><col class="xd" style="width:90px"><col style="width:170px"></colgroup>
  <thead><tr><th>항목</th><th>수량(건)</th><th>단가(원)</th><th class="xd">할인율</th><th>금액(원)</th></tr></thead>
  <tbody data-items>${rows}${EMPTY(5)}</tbody></table>
 <div class="sumrow">
  <div class="pay pay-blk"><h3>결제 정보</h3>
   <p><b>${D.pay.bank}</b> <span class="num">${D.pay.acct}</span></p><p>예금주 ${D.pay.holder}</p><p>대금지불조건: ${D.pay.terms}</p>
   <p>${linkA('', D.links.biz, '사업자등록증')} &nbsp; ${linkA('', D.links.bank, '통장사본')}</p></div>
  <div class="sm">
   <div class="row" data-row="msrp"><span>정가 합계</span><b class="num">${D.sum.msrp}원</b></div>
   <div class="row dc" data-row="disc"><span>할인 금액 (${D.sum.discPct})</span><b class="num">${D.sum.disc}원</b></div>
   <div class="row" data-row="supply"><span>공급가액</span><b class="num">${D.sum.supply}원</b></div>
   <div class="row" data-row="vat"><span>부가세 (10%)</span><b class="num"${VAT()}>${D.sum.vat}원</b></div>
   <div class="row" data-row="sub" hidden><span>${subLabel}</span><b class="num">${D.sum.sub.amt}원</b></div>
   <div class="row" data-row="round" hidden><span>${roundingText}</span><b class="num"${CUT()}>${D.sum.cut}원</b></div>
   <div class="gt"><span>합계</span><span class="num"${GT()}>${D.sum.grand}원</span></div>
   <div class="tp"><span>총 결제 금액</span><b class="num"${GT()}>${D.sum.grand}원</b></div>
  </div>
 </div>
 <div class="notes"><h3>참고사항</h3>
  ${D.notes.map((n, i) => `<p><i class="num">${i + 1}.</i><span>${n}</span></p>`).join('')}</div>
 <div class="foot"><img class="bd" src="assets/badges-logo.png" alt="인증 마크"><img class="st" src="assets/forcs-strengths.png" alt="FORCS 강점 - 31년 업력, 100% 자체 기술력, 시장 점유율 1위, 글로벌 진출, IPO 상장, 50여 개 수상"></div>
</div>`;
  const comment = `<!-- 시안 D 차분한 비즈니스형: 네이비 단색(#0B3C66, 사이드바 없음, 면 채움은 합계 한 곳).
  네이비는 메인 블루 #0E73C3 의 어두운 톤 파생이며 가이드 팔레트 밖 1색이다. 채택 시 마케팅 협의 대상.
  나머지는 가이드 회색(#555555 #CCCCCC #F4F4F4)만 사용. 그라데이션·이모지·둥근 모서리 없음.
  마케팅: promo-full.png 제외, 인증 마크와 FORCS 강점 배너는 하단 한 줄로 축소.
${logoNote} -->`;
  return page('시안 D 차분한 비즈니스형', '', css, body, comment);
}

// ================================================================ E  guide applied
function buildE() {
  const rows = D.sections.map((s) => `
   <tr class="cat"><td colspan="5" data-cs="5">${s.label}</td></tr>` + s.items.map((it) => `
   <tr><td><p class="it">${it.name}</p><div class="nt">${it.note}</div></td>
    <td class="r n num">${it.qty}</td>
    <td class="r n num">${it.unit}${it.offer !== null ? `<div class="red xd">→ ${it.offer}</div>` : ''}</td>
    <td class="r n num xd">${it.disc}</td>
    <td class="r">${it.msrp ? `<div class="msrp xd">(정가 ${it.msrp})</div><div class="amt" data-vs="${it.msrp}">${it.amt}</div>` : `<span class="amt k">${it.amt}</span>`}</td></tr>`).join('')).join('');
  const css = `
/* 팔레트: 가이드 hex 만. Blue #0E73C3 / Black / White / Light Blue #F2F9FF / Light Gray #F4F4F4, 보조 회색 #555555 #CCCCCC(가이드 p.8) */
:root{--blue:#0E73C3;--ink:#000;--ink2:#555555;--line:#CCCCCC;--lb:#F2F9FF;--lg:#F4F4F4}
.paper{display:flex}
aside{width:247px;flex:none;display:flex;flex-direction:column;background:var(--lb);border-right:1px solid var(--blue)}
.a-top{padding:26px 16px 16px}
.logo{width:150px;height:auto;margin:0 auto 6px}
.logo2{width:104px;height:auto;margin:0 auto 14px}
.badge-wrap{border-top:1px solid var(--line);padding-top:14px}
.badge-wrap img{width:100%;height:auto}
.a-mid{flex:1;padding:4px 14px 0 16px}
.blk{padding:16px 0;border-top:1px solid var(--line)}
.blk h3{font-family:${FH};font-size:12px;font-weight:600;color:var(--blue);margin-bottom:8px}
.blk p{font-size:14px;line-height:1.6;color:var(--ink2)}
.blk p.big{font-size:18px;font-weight:400;color:var(--ink);line-height:1.35;margin-bottom:4px}
.blk p.mid{font-size:16px;font-weight:400;color:var(--ink);margin-bottom:4px}
.blk p small{font-size:13px;font-weight:400;color:var(--ink2)}
.blk p b{font-weight:400;color:var(--ink)}
.ceo{display:flex;align-items:center;gap:10px;margin-top:10px}
.ceo>span:first-child{font-size:14px;color:var(--ink);font-weight:400}
.a-pay{padding:0 14px 18px 16px}
.a-pay .blk p{font-size:13px;line-height:1.55}
.a-pay a{color:var(--ink);text-decoration:underline;font-weight:400}
.links{display:flex;flex-direction:column;gap:4px;margin-top:10px}
.tot{background:var(--blue);color:#fff;padding:18px 14px 22px 16px}
.tot h3{font-family:${FH};font-size:12px;font-weight:600;margin-bottom:6px}
.tot p{font-family:${FH};font-size:22px;font-weight:800;white-space:nowrap}
main{flex:1;min-width:0;padding:30px 12px 0 16px;display:flex;flex-direction:column}
header{display:flex;justify-content:space-between;align-items:flex-end;padding-bottom:14px;border-bottom:2px solid var(--blue);margin-bottom:14px}
h1{display:inline-flex;align-items:center;gap:8px;font-family:${FH};font-size:30px;font-weight:800;color:var(--ink);white-space:nowrap;line-height:1.2}
h1 img{height:32px;width:auto}
.lab{font-size:12px;font-weight:600;color:var(--ink2);margin-bottom:3px}.lab em{font-style:normal;font-weight:400}
.qn{font-size:14px;font-weight:400;color:var(--ink);text-align:right;white-space:nowrap}
.dates{display:grid;grid-template-columns:1fr 1fr;gap:20px;background:var(--lg);padding:14px 16px;margin-bottom:18px}
.dates p{font-size:18px;font-weight:400;white-space:nowrap}
.dates small{font-size:14px;font-weight:400;color:var(--ink2)}
table{width:100%;border-collapse:collapse;text-align:left;table-layout:fixed}
th{padding:8px 0;font-size:12px;font-weight:600;color:var(--ink)}
thead tr{border-bottom:1px solid var(--ink)}
.r{text-align:right}
tbody td{padding:13px 0;vertical-align:top;border-bottom:1px solid var(--line)}
tbody tr.cat td{padding:9px 0 9px 12px;font-family:${FH};font-size:14px;font-weight:600;color:var(--blue);background:var(--lb);border-left:4px solid var(--blue)}
.it{font-weight:600;font-size:14px}
.nt{font-size:13px;line-height:1.6;margin-top:3px;color:var(--ink2);padding-right:12px}
td.n{font-size:14px;font-weight:400;white-space:nowrap}
.red{font-size:11px;color:var(--blue);font-weight:400}
.msrp{font-size:11px;color:var(--ink2);white-space:nowrap}
.amt{font-size:14px;font-weight:400;color:var(--blue);white-space:nowrap}.amt.k{color:var(--ink)}
.sum{margin-top:26px;display:flex;justify-content:flex-end}
.sum>div{width:65%;border:1px solid var(--line);border-bottom:0}
.sum .body{padding:4px 16px 6px;background:var(--lg)}
.row{display:flex;justify-content:space-between;align-items:center;font-size:14px;padding:8px 0;border-bottom:1px solid var(--line)}
.row:last-child{border-bottom:0}
.row span:first-child{font-weight:400;color:var(--ink2)}
.row b{font-weight:400;white-space:nowrap}
.row.rd{margin:0 -16px;padding:8px 16px 8px 13px;background:#fff;border-left:3px solid var(--blue)}
.row.rd span:first-child,.row.rd b{color:var(--blue)}
.grand{font-family:${FH};padding:14px 16px;display:flex;justify-content:space-between;align-items:center;background:var(--blue);color:#fff}
.grand span:first-child{font-size:18px;font-weight:800}.grand span:last-child{font-size:20px;font-weight:800;white-space:nowrap}
.notes{margin-top:26px;border:1px solid var(--line);padding:14px 18px 8px}
.notes h3{font-family:${FH};font-size:12px;font-weight:600;color:var(--blue);margin-bottom:8px}
.notes p{display:flex;gap:10px;font-size:13px;line-height:1.85;margin-bottom:2px}
.notes p i{font-style:normal;font-weight:400;color:var(--ink2);flex:none;width:18px}
.foot{margin-top:auto;margin-left:-16px;margin-right:-12px;border-top:1px solid var(--line);padding:14px 16px 20px;background:#fff}
.foot img{width:100%;height:auto}
.pdf-target-link{color:var(--ink);text-decoration:underline;font-weight:400}
`;
  const body = `
<div class="paper" id="preview-panel">
<aside>
 <div class="a-top">
  <img class="logo" src="assets/eformsign-logo-blue.png" alt="eformsign 로고">
  <div class="badge-wrap"><img src="assets/badges-logo.png" alt="인증 마크"></div>
 </div>
 <div class="a-mid">
  <div class="blk"><h3>공급사</h3>
   <img class="logo2" src="assets/forcs-ci-en-original.png" alt="FORCS 로고" style="margin:0 0 12px">
   <p class="big">${D.supplier.name}</p><p>서울특별시 강남구 <span class="nb">논현로 646 ${D.supplier.bldg}</span></p><p>사업자등록번호: <span class="nb num">${D.supplier.bizNo}</span></p><p>${D.supplier.email}</p><p class="nb num">${D.supplier.tel}</p>
   <div class="ceo"><span class="nb">대표이사 ${D.supplier.ceo}</span>${sealSpans('omitted')}</div></div>
  <div class="blk"><h3>고객사</h3><p class="big">${D.customer.name}</p><p>${D.customer.manager}</p><p>${D.customer.email}</p><p class="nb num">${D.customer.tel}</p></div>
  <div class="blk"><h3>영업 담당자</h3><p class="mid">${D.sales.name} <small>${D.sales.title}</small></p><p>${D.sales.email}</p><p class="nb num">${D.sales.mobile}</p><p class="nb num">${D.sales.direct}</p></div>
 </div>
 <div class="a-pay pay-blk">
  <div class="blk"><h3>결제 정보</h3>
   <p class="mid" style="font-size:16px">${D.pay.bank}</p><p class="nb num"><b>${D.pay.acct}</b></p><p>예금주: ${D.pay.holder}</p><p style="margin-top:4px">대금지불조건: ${D.pay.terms}</p>
   <div class="links">${linkA('', D.links.biz, '사업자등록증')}${linkA('', D.links.bank, '통장사본')}</div></div>
 </div>
 <div class="tot"><h3>총 결제 금액</h3><p class="num"${GT()}>${D.sum.grand}원</p></div>
</aside>
<main>
 <header><h1><span data-pub hidden>공공용 </span>이폼사인 <img class="ai-i" src="assets/ai-icon.png" alt="AI"> 견적서</h1><div><div class="lab" style="text-align:right">견적번호</div><div class="qn num">${D.quoteNo}</div></div></header>
 <div class="dates">
  <div><div class="lab">견적일</div><p class="num"><span class="nb">${D.date}</span> <small>(${D.dow})</small></p></div>
  <div><div class="lab">견적 기한 <em>(${D.validity})</em></div><p class="num"><span class="nb">${D.due}</span> <small>(${D.dueDow})</small></p></div>
 </div>
 <table class="num"><colgroup><col><col style="width:84px"><col style="width:110px"><col class="xd" style="width:80px"><col style="width:140px"></colgroup>
  <thead><tr><th>항목</th><th class="r">수량(건)</th><th class="r">단가(원)</th><th class="r xd">할인율</th><th class="r">금액(원)</th></tr></thead>
  <tbody data-items>${rows}${EMPTY(5)}</tbody></table>
 <div class="sum"><div><div class="body num">
  <div class="row" data-row="msrp"><span>정가 합계</span><span style="color:var(--ink2);white-space:nowrap">${D.sum.msrp}원</span></div>
  <div class="row rd" data-row="disc"><span>할인 금액 (${D.sum.discPct})</span><b>${D.sum.disc}원</b></div>
  <div class="row" data-row="supply"><span>공급가액</span><b>${D.sum.supply}원</b></div>
  <div class="row" data-row="vat"><span>부가세 (10%)</span><b${VAT()}>${D.sum.vat}원</b></div>
  <div class="row" data-row="sub" hidden><span>${subLabel}</span><b>${D.sum.sub.amt}원</b></div>
  <div class="row" data-row="round" hidden><span>${roundingText}</span><b${CUT()}>${D.sum.cut}원</b></div>
 </div><div class="grand num"><span>합계</span><span${GT()}>${D.sum.grand}원</span></div></div></div>
 <div class="notes"><h3>참고사항</h3>
  ${D.notes.map((n, i) => `<p><i class="num">${i + 1}.</i><span>${n}</span></p>`).join('')}</div>
 <div class="foot"><img src="assets/forcs-strengths.png" alt="FORCS 강점 - 31년 업력, 100% 자체 기술력, 시장 점유율 1위, 글로벌 진출, IPO 상장, 50여 개 수상"></div>
</main></div>`;
  const comment = `<!-- 시안 E 가이드 적용: 기존 구조(좌 사이드바 22% + 본문) 유지, 팔레트 #0E73C3 / #F2F9FF / #F4F4F4 / 흑백 / 보조 회색.
  글꼴: 제목 Paperlogy 8(800)·섹션 제목 Paperlogy 6(600)·본문 Pretendard Regular(가이드 준수). 나눔스퀘어 폐기(사용자 결정 2026-10-23).
  AI 아이콘(assets/ai-icon.png)은 앱 기본 제목에 포함되나 청록·보라 그라데이션이라 가이드 팔레트 밖 — 마케팅 협의 필요.
  마케팅: promo-full.png 제외, 인증 마크 사이드바 유지, FORCS 강점 배너 본문 전폭 유지.
${logoNote} -->`;
  return page('시안 E 가이드 적용', '', css, body, comment);
}

writeFileSync(join(OUT, 'mock-b-excel.html'), buildB());
writeFileSync(join(OUT, 'mock-c-traditional.html'), buildC());
writeFileSync(join(OUT, 'mock-d-business.html'), buildD());
writeFileSync(join(OUT, 'mock-e-guide.html'), buildE());
console.log('built 4 mockups');
