import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useModalDialog } from './common/useModalDialog';

interface ConfirmModalProps {
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    onConfirm: () => void;
    onCancel: () => void;
    isDestructive?: boolean;
    /** 세 번째 선택지(예: 「그대로 두고 바꾸기」). 있으면 취소와 확인 사이에 보인다 */
    secondaryLabel?: string;
    onSecondary?: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
    isOpen,
    title,
    message,
    confirmLabel = '확인',
    cancelLabel = '취소',
    onConfirm,
    onCancel,
    isDestructive = false,
    secondaryLabel,
    onSecondary,
}) => {
    const titleId = useId();
    const messageId = useId();
    // 지우는 확인창은 취소에 먼저 초점을 둔다(Enter 한 번으로 지우지 않게)
    const cancelRef = useRef<HTMLButtonElement>(null);
    const confirmRef = useRef<HTMLButtonElement>(null);
    const modalRef = useModalDialog<HTMLDivElement>({
        isOpen,
        onClose: onCancel,
        initialFocusRef: isDestructive ? cancelRef : confirmRef,
    });

    useEffect(() => {
        if (!isOpen) return;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = 'unset';
        };
    }, [isOpen]);

    if (!isOpen) return null;

    return createPortal(
        <div className="editor-kr fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/40">
            <div
                ref={modalRef}
                className="w-full max-w-md bg-white rounded-xl shadow-xl p-6"
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                aria-describedby={messageId}
                data-testid="confirm-modal"
            >
                <h3 id={titleId} className="text-lg font-semibold text-gray-900 mb-2">{title}</h3>
                <p id={messageId} className="text-sm text-gray-600 mb-6 leading-relaxed" style={{ textWrap: 'pretty' }}>{message}</p>

                <div className="flex flex-wrap justify-end gap-3">
                    <button
                        ref={cancelRef}
                        type="button"
                        onClick={onCancel}
                        className="inline-flex h-9 items-center px-4 text-sm font-semibold text-gray-700 bg-white border border-gray-300 hover:bg-gray-50 rounded-lg transition-colors"
                    >
                        {cancelLabel}
                    </button>
                    {secondaryLabel && onSecondary && (
                        <button
                            type="button"
                            onClick={onSecondary}
                            className="inline-flex h-9 items-center px-4 text-sm font-semibold text-[var(--forcs-navy)] bg-white border border-[var(--forcs-navy-line)] hover:bg-[var(--forcs-navy-soft)] rounded-lg transition-colors"
                        >
                            {secondaryLabel}
                        </button>
                    )}
                    <button
                        ref={confirmRef}
                        type="button"
                        onClick={onConfirm}
                        className={`inline-flex h-9 items-center px-4 text-sm font-semibold text-white rounded-lg transition-colors ${isDestructive
                                ? 'bg-red-600 hover:bg-red-700'
                                : 'bg-[var(--forcs-navy)] hover:bg-[var(--forcs-navy-dark)]'
                            }`}
                    >
                        {confirmLabel}
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
};
