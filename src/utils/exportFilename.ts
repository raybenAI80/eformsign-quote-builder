/**
 * PDF·PNG 파일 이름 정리. 파일 이름에 쓸 수 없거나 헷갈리는 글자 ( ) / \ : * ? " < > | 를 지우고,
 * 그 자리에 생긴 밑줄·공백 덩어리를 밑줄 하나로 줄인다.
 * 예: 「견적서_(주)포시에스_20261215」 → 「견적서_주포시에스_20261215」 (예전: 「견적서__주_포시에스_…」).
 * 괄호는 지우고(「(주)」→「주」), 나머지 금지 글자는 밑줄로 바꾼다.
 */
export const sanitizeExportFilename = (name: string, ext: 'pdf' | 'png'): string => {
  const base = name
    .replace(/[()]/g, '')
    .replace(/[/\\:*?"<>|]/g, '_')
    .replace(/_{2,}/g, '_')
    .replace(/^[_\s]+|[_\s]+$/g, '');
  return `${base || '견적서'}.${ext}`;
};
