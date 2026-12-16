import React, { useState, useEffect } from 'react';
import Joyride, { CallBackProps, STATUS, Step, ACTIONS, EVENTS } from 'react-joyride';

const ONBOARDING_KEY = 'eformsign_quote_onboarding_completed';

interface OnboardingTourProps {
    run: boolean;
    onComplete: () => void;
}

// 투어 문구는 화면에 실제로 보이는 버튼·탭 이름을 그대로 쓴다. 기능이 바뀌면 이 문구도 함께 고친다.
const steps: Step[] = [
    {
        target: 'body',
        content: (
            <div className="text-center">
                <h2 className="text-xl font-bold text-gray-900 mb-3">견적서 빌더 사용가이드</h2>
                <p className="text-gray-600">
                    화면 구성과 주요 기능을 차례로 짧게 안내합니다.
                </p>
            </div>
        ),
        placement: 'center',
        disableBeacon: true,
    },
    {
        target: '[data-tour="step-bar"]',
        content: (
            <div className="text-left">
                <h3 className="font-bold text-gray-900 mb-2">작업 단계</h3>
                <p className="text-gray-600 text-sm">견적서는 탭 4개로 나눠 작성합니다.</p>
                <ul className="mt-2 text-sm text-gray-600 space-y-1">
                    <li>• <strong>옵션 설정</strong>: 견적서 종류(일반·공공·AI·구축형), 할인율 열 표시, 끝전 절사, 직인 표시, 저장한 템플릿 불러오기</li>
                    <li>• <strong>기본 정보</strong>: 견적 일자·기한, 고객사, 영업 담당자, <span className="whitespace-nowrap">참조 사항</span></li>
                    <li>• <strong>항목</strong>: 품목 추가, 수량·단가·할인 입력</li>
                    <li>• <strong>기록</strong>: 버전 저장과 불러오기, 템플릿으로 저장</li>
                </ul>
            </div>
        ),
        placement: 'bottom',
        disableBeacon: true,
    },
    {
        target: '[data-tour="workspace"]',
        content: (
            <div className="text-left">
                <h3 className="font-bold text-gray-900 mb-2">기본 정보</h3>
                <p className="text-gray-600 text-sm mb-2">
                    견적 일자, 견적 기한(1·2·3·6개월), 고객사, 영업 담당자를 입력합니다.
                    로그인하면 영업 담당자 이름과 이메일이 자동으로 채워집니다.
                </p>
                <ul className="text-sm text-gray-600 space-y-1">
                    <li>• 참조 사항에는 요금제(충전형·구독형)나 구축형에 맞는 기본 문구를 불러올 수 있습니다. 품목과 맞지 않는 문장이 남아 있으면 경고가 뜹니다.</li>
                    <li>• 앱을 다시 열면 고객사 정보는 비워지고 견적 일자는 오늘로 바뀝니다.</li>
                </ul>
            </div>
        ),
        placement: 'center',
        disableBeacon: true,
    },
    {
        target: '[data-tour="step-bar"]',
        content: (
            <div className="text-left">
                <h3 className="font-bold text-gray-900 mb-2">항목</h3>
                <p className="text-gray-600 text-sm mb-2">
                    <strong>일반 기업용 / 정부·공공기관용 / 지원사업용</strong> 중 하나를 고르면 맞는 품목 버튼이 나옵니다. 버튼을 누르면 품목이 추가됩니다. 옵션 설정에서 견적서 종류를 <strong>구축형 견적서</strong>로 고르면 이 구분 대신 구축형 품목 버튼이 나옵니다.
                </p>
                <ul className="text-sm text-gray-600 space-y-1">
                    <li>• 충전형 문서는 수량에 따라 단가가 바뀝니다(10건 이하 1,000원, 11건 이상 800원, 최대 3,000건).</li>
                    <li>• <strong>할인단가</strong>나 <strong>할인율</strong> 중 하나를 넣으면 다른 하나는 자동으로 계산됩니다.</li>
                    <li>• 단가 칸에 "별도", "무료" 같은 글자도 넣을 수 있습니다.</li>
                    <li>• 비고에는 굵게·기울임·색상 서식을 줄 수 있습니다.</li>
                    <li>• <strong>지원사업용</strong>은 지원율(%)을 넣으면 합계를 정가 + 부가세 − 지원금으로 계산합니다.</li>
                </ul>
            </div>
        ),
        placement: 'bottom',
        disableBeacon: true,
    },
    {
        target: '[data-tour="preview-panel"]',
        content: (
            <div className="text-left">
                <h3 className="font-bold text-gray-900 mb-2">실시간 미리보기</h3>
                <p className="text-gray-600 text-sm mb-2">입력한 내용이 견적서에 바로 반영됩니다.</p>
                <ul className="text-sm text-gray-600 space-y-1">
                    <li>• 할인이 있으면 합계 영역에 할인 금액과 할인율이 나옵니다. 이 할인율은 크레딧 행을 빼고 계산합니다.</li>
                    <li>• 결제 정보(계좌·대금 지불 조건)는 Enterprise 품목이 있을 때만 나옵니다.</li>
                </ul>
            </div>
        ),
        placement: 'left',
        disableBeacon: true,
    },
    {
        target: '[data-tour="header-actions"]',
        content: (
            <div className="text-left">
                <h3 className="font-bold text-gray-900 mb-2">저장과 내보내기</h3>
                <ul className="text-sm text-gray-600 space-y-1">
                    <li>• <strong>PDF</strong>: 견적서를 PDF로 저장합니다. 옆의 ▾ 메뉴에서 「A4 한 장에 맞춰 저장」과 「여러 쪽으로 나눠 저장」 중 고르면 다음에도 그 방식으로 저장합니다.</li>
                    <li>• <strong>PNG</strong>: 견적서를 이미지 한 장으로 저장합니다.</li>
                    <li>• 필수 항목(라벨 옆 <span className="text-red-600">*</span>)이 비어 있으면 저장을 멈추고, 빈 칸을 빨간 테두리로 표시한 뒤 첫 칸으로 이동합니다.</li>
                    <li>• <strong>초기화</strong>: 고객사 정보와 항목을 비웁니다. 영업 담당자 정보와 옵션 설정(견적서 종류·직인 등)은 그대로 두고, 끝전 절사는 고객 구분과 함께 「사용 안 함」으로 돌아갑니다.</li>
                    <li>• <strong>미리보기</strong> 스위치로 오른쪽 미리보기를 켜고 끕니다.</li>
                </ul>
            </div>
        ),
        placement: 'bottom',
        disableBeacon: true,
    },
    {
        target: '[data-tour="multi-quote"]',
        content: (
            <div className="text-left">
                <h3 className="font-bold text-gray-900 mb-2">멀티 견적</h3>
                <ul className="text-sm text-gray-600 space-y-1">
                    <li>• 작성 중인 견적서에 이름을 붙여 50개까지 저장합니다.</li>
                    <li>• 50개가 찼거나 저장 공간이 부족하면 저장되지 않고 안내가 뜹니다. 필요 없는 견적서를 지운 뒤 다시 저장하세요.</li>
                    <li>• 이름·고객사·견적번호로 저장한 견적서를 찾을 수 있습니다.</li>
                    <li>• 여러 개를 체크하면 체크한 순서가 「페이지 순서」에 표시되고, <strong>병합 PDF</strong>를 누르면 한 파일로 합쳐 저장합니다.</li>
                </ul>
            </div>
        ),
        placement: 'bottom',
        disableBeacon: true,
    },
    {
        target: 'body',
        content: (
            <div className="text-center">
                <h2 className="text-xl font-bold text-gray-900 mb-3">안내를 마쳤습니다</h2>
                <p className="text-gray-600">
                    헤더의 <strong>사용가이드</strong> 버튼을 누르면 언제든 다시 볼 수 있습니다.
                </p>
                <p className="mt-3 text-xs text-gray-500">
                    기능 사용 횟수를 집계합니다. 견적 내용은 기록하지 않습니다.
                </p>
            </div>
        ),
        placement: 'center',
        disableBeacon: true,
    },
];

// 한글 locale 설정
const koreanLocale = {
    back: '이전',
    close: '닫기',
    last: '완료',
    next: '다음',
    nextLabelWithProgress: '다음',
    open: '열기',
    skip: '건너뛰기',
};

// 항목 관리 단계의 인덱스 (0부터 시작)
const ITEM_MANAGEMENT_STEP_INDEX = 3;

interface OnboardingTourPropsWithTab {
    run: boolean;
    onComplete: () => void;
    onTabChange?: (tab: string) => void;
}

export const OnboardingTour: React.FC<OnboardingTourPropsWithTab> = ({ run, onComplete, onTabChange }) => {
    const [stepIndex, setStepIndex] = useState(0);

    useEffect(() => {
        if (run) {
            setStepIndex(0);
        }
    }, [run]);

    const handleJoyrideCallback = (data: CallBackProps) => {
        const { action, index, status, type } = data;
        const finishedStatuses: string[] = [STATUS.FINISHED, STATUS.SKIPPED];

        if (finishedStatuses.includes(status)) {
            localStorage.setItem(ONBOARDING_KEY, 'true');
            onComplete();
        } else if (type === EVENTS.STEP_AFTER || type === EVENTS.TARGET_NOT_FOUND) {
            const nextStepIndex = index + (action === ACTIONS.PREV ? -1 : 1);

            if (index === 1 && action === ACTIONS.NEXT) {
                onTabChange?.('basic');
                setTimeout(() => setStepIndex(nextStepIndex), 100);
            } else if (index === ITEM_MANAGEMENT_STEP_INDEX - 1 && action === ACTIONS.NEXT) {
                onTabChange?.('items');
                setTimeout(() => setStepIndex(nextStepIndex), 100);
            } else if (index === ITEM_MANAGEMENT_STEP_INDEX && action === ACTIONS.PREV) {
                onTabChange?.('basic');
                setTimeout(() => setStepIndex(nextStepIndex), 100);
            } else {
                setStepIndex(nextStepIndex);
            }
        }
    };

    return (
        <Joyride
            steps={steps}
            run={run}
            stepIndex={stepIndex}
            continuous
            showSkipButton
            scrollToFirstStep
            disableOverlayClose
            hideCloseButton={false}
            callback={handleJoyrideCallback}
            locale={koreanLocale}
            styles={{
                options: {
                    primaryColor: '#0B3C66',
                    zIndex: 10000,
                },
                tooltip: {
                    borderRadius: 12,
                    padding: 20,
                },
                // 한국어 줄바꿈: 어절 안에서 줄을 나누지 않는다 (klreq §7.1, anywhere 금지)
                tooltipContainer: {
                    wordBreak: 'keep-all',
                    overflowWrap: 'break-word',
                    lineBreak: 'strict',
                },
                buttonNext: {
                    borderRadius: 8,
                    padding: '10px 20px',
                    fontWeight: 600,
                },
                buttonBack: {
                    borderRadius: 8,
                    padding: '10px 20px',
                    marginRight: 8,
                },
                buttonSkip: {
                    color: '#5B6672',
                },
            }}
        />
    );
};

// Helper function to check if onboarding has been completed
export const hasCompletedOnboarding = (): boolean => {
    return localStorage.getItem(ONBOARDING_KEY) === 'true';
};

// Helper function to reset onboarding (for "도움말" button)
export const resetOnboarding = (): void => {
    localStorage.removeItem(ONBOARDING_KEY);
};
