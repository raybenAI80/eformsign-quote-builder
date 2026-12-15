/** @type {import('tailwindcss').Config} */

// 편집기 팔레트 A(2026-12-15): 견적서 문서와 같은 네이비 #0B3C66 하나를 강조색으로 쓴다.
// 컴포넌트 곳곳에 하드코딩된 blue·indigo·purple·teal 등 강조 계열을 한 번에 네이비 단계로 돌린다.
// 견적서 출력(src/components/preview)은 Tailwind 색·모서리 클래스를 쓰지 않으므로 PDF 모양은 바뀌지 않는다.
const navy = {
    50: '#F1F5F9',
    100: '#E8EFF6',
    200: '#D3DFEA',
    300: '#B9CBDD',
    400: '#6F8FB0',
    500: '#1F5283',
    600: '#0B3C66',
    700: '#082E4F',
    800: '#072642',
    900: '#051D33',
    950: '#041627',
};

// 위험·오류: 견적서 직인 빨강 #C62828 을 조금 누른 계열. 의미가 있을 때만 쓴다.
const danger = {
    50: '#FBF1F0',
    100: '#F6DFDD',
    200: '#ECBDB9',
    300: '#DD928C',
    400: '#C9625A',
    500: '#B83A32',
    600: '#A8322B',
    700: '#8A2A24',
    800: '#6E221E',
    900: '#561B18',
    950: '#3A1210',
};

// 주의(크레딧 초과 안내 등)
const caution = {
    50: '#FAF6EE',
    100: '#F3E9D3',
    200: '#E7D3A8',
    300: '#D6B678',
    400: '#C39A4B',
    500: '#A97F2C',
    600: '#8C6922',
    700: '#70541C',
    800: '#574117',
    900: '#433212',
    950: '#2B200B',
};

// 완료·정상
const success = {
    50: '#EFF6F2',
    100: '#DAEBE2',
    200: '#B6D6C5',
    300: '#89BBA0',
    400: '#5A9C7B',
    500: '#2F7D5A',
    600: '#286B4D',
    700: '#21583F',
    800: '#1A4532',
    900: '#143527',
    950: '#0C2219',
};

export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            fontFamily: {
                sans: ['Pretendard', 'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR', 'sans-serif'],
                heading: ['Paperlogy', 'Pretendard', 'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR', 'sans-serif'],
            },
            colors: {
                navy,
                blue: navy,
                indigo: navy,
                purple: navy,
                violet: navy,
                sky: navy,
                cyan: navy,
                teal: navy,
                red: danger,
                rose: danger,
                orange: danger,
                amber: caution,
                yellow: caution,
                green: success,
                emerald: success,
            },
            // 모서리는 두 값: 입력·버튼 8px, 카드·패널·모달 12px (원형은 full 그대로)
            borderRadius: {
                sm: '8px',
                DEFAULT: '8px',
                md: '8px',
                lg: '8px',
                xl: '12px',
                '2xl': '12px',
                '3xl': '12px',
            },
        },
    },
    plugins: [],
}
