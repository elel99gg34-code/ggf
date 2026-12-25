// 자주 쓰는 작업 크기.  dpi 가 있으면 인쇄용(mm)
const mm = (w, h) => ({ w: Math.round((w * 300) / 25.4), h: Math.round((h * 300) / 25.4), dpi: 300 });
export const SIZES = [
  { id: 'square', name: '인스타그램 게시물', w: 1080, h: 1080, cat: 'SNS' }, { id: 'portrait', name: '인스타그램 세로', w: 1080, h: 1350, cat: 'SNS' }, { id: 'story', name: '스토리·릴스·쇼츠', w: 1080, h: 1920, cat: 'SNS' },
  { id: 'thumb', name: '유튜브 썸네일', w: 1280, h: 720, cat: '영상' }, { id: 'channel', name: '유튜브 채널 아트', w: 2560, h: 1440, cat: '영상' }, { id: 'slide', name: '발표 자료 16:9', w: 1920, h: 1080, cat: '문서' }, { id: 'card', name: '카드뉴스', w: 1080, h: 1080, cat: 'SNS' },
  { id: 'blog', name: '블로그 대표 이미지', w: 1200, h: 630, cat: 'SNS' }, { id: 'detail', name: '상세 페이지', w: 860, h: 3000, cat: '쇼핑' }, { id: 'banner', name: '가로 배너', w: 1200, h: 400, cat: '쇼핑' }, { id: 'kakao', name: '카카오톡 프로필', w: 640, h: 640, cat: 'SNS' }, { id: 'wall', name: '컴퓨터 배경화면', w: 1920, h: 1080, cat: '영상' },
  { id: 'a4', name: 'A4 세로', ...mm(210, 297), cat: '인쇄' }, { id: 'a4w', name: 'A4 가로', ...mm(297, 210), cat: '인쇄' }, { id: 'a3', name: 'A3 포스터', ...mm(297, 420), cat: '인쇄' }, { id: 'a5', name: 'A5 전단지', ...mm(148, 210), cat: '인쇄' }, { id: 'post', name: '엽서', ...mm(100, 148), cat: '인쇄' }, { id: 'namecard', name: '명함', ...mm(90, 50), cat: '인쇄' }, { id: 'sign', name: '현수막 (10분의 1)', ...mm(500, 90), cat: '인쇄' }, { id: 'sticker', name: '원형 스티커', ...mm(50, 50), cat: '인쇄' },
];
