import React from 'react';

export type TabId = 'basic' | 'items' | 'options' | 'history';

interface StepBarProps {
    activeTab: TabId;
    onTabChange: (id: TabId) => void;
    itemsCount: number;
    historyCount: number;
    stepStates: Record<TabId, 'ok' | 'pending' | 'error'>;
}

export const StepBar: React.FC<StepBarProps> = ({
    activeTab,
    onTabChange,
    itemsCount,
    historyCount,
}) => {
    const steps = [
        { id: 'options', label: '옵션 설정', num: 1 },
        { id: 'basic', label: '기본 정보', num: 2 },
        { id: 'items', label: '항목', badge: `${itemsCount || 0}건`, num: 3 },
        { id: 'history', label: '기록', badge: `${historyCount || 0}개`, num: 4 },
    ];

    // 반응형 처리를 위한 ResizeObserver, Header.tsx와 동일한 방식
    const containerRef = React.useRef<HTMLDivElement>(null);
    const [width, setWidth] = React.useState(1000);

    React.useEffect(() => {
        if (!containerRef.current) return;

        const observer = new ResizeObserver((entries) => {
            for (const entry of entries) {
                setWidth(entry.contentRect.width);
            }
        });

        observer.observe(containerRef.current);
        return () => observer.disconnect();
    }, []);

    const showFullLabel = width > 480;
    const showBadge = width > 550;

    // 신호는 하나만 쓴다: 현재 단계만 네이비로 채운다. 완료 체크·점·펄스·오류색은 쓰지 않는다.
    // stepStates 는 props 계약을 지키려고 받기만 한다(입력 오류는 각 탭의 칸 옆에서 알린다).
    return (
        <div className="w-full" ref={containerRef} data-tour="step-bar">
            <div className={`flex w-full items-center gap-1 rounded-xl border border-[var(--forcs-border)] bg-white`}>
                {steps.map((step) => {
                    const active = activeTab === step.id;
                    const isVeryNarrow = width < 350;
                    const shouldShowLabel = showFullLabel || (active && !isVeryNarrow);

                    return (
                        <button
                            key={step.id}
                            type="button"
                            aria-current={active ? 'step' : undefined}
                            className={`flex min-w-0 flex-1 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--forcs-focus)] ${active
                                ? 'bg-[var(--forcs-navy)] text-white'
                                : 'text-[color:var(--forcs-text-muted)] hover:bg-gray-100 hover:text-[var(--forcs-text)]'
                                } ${showFullLabel ? 'h-10 gap-2 px-3' : 'h-9 gap-1 px-2'}`}
                            onClick={() => onTabChange(step.id as TabId)}
                            title={!shouldShowLabel ? step.label : undefined}
                        >
                            <span className={`text-xs font-semibold tabular-nums ${active ? 'text-white/70' : 'text-gray-500'}`}>
                                {step.num}
                            </span>
                            {shouldShowLabel && (
                                <span className="whitespace-nowrap text-[13px] font-semibold">{step.label}</span>
                            )}
                            {step.badge && showBadge && shouldShowLabel && (
                                <span className={`whitespace-nowrap text-xs tabular-nums ${active ? 'text-white/70' : 'text-gray-500'}`}>
                                    {step.badge}
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>
        </div>
    );
};
