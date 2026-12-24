// 도구 목록. 메인(트레이)·실행기·본창이 모두 이 목록 하나를 본다.
export type CatId = 'screen' | 'file' | 'media' | 'text' | 'calc' | 'time' | 'system' | 'dev'
export const CATS: { id: CatId; name: string }[] = [
  { id: 'screen', name: '화면' }, { id: 'file', name: '파일' }, { id: 'media', name: '이미지·PDF·영상' }, { id: 'text', name: '글' },
  { id: 'calc', name: '계산' }, { id: 'time', name: '시간' }, { id: 'system', name: '시스템' }, { id: 'dev', name: '개발' },
]

export interface ToolMeta {
  id: string; cat: CatId; name: string; desc: string; icon: string
  /** 검색에만 쓰는 낱말 */
  words?: string
  /** 놓으면 이 도구를 권할 확장자. '*'는 모든 파일, 'dir'은 폴더 */
  accepts?: string[]
  /** 파일을 놓았을 때 보여 줄 말 */
  dropLabel?: string
}

export const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif', 'heic', 'heif', 'ico', 'svg']
export const VIDEO_EXT = ['mp4', 'mov', 'mkv', 'avi', 'webm', 'wmv', 'm4v', 'flv', 'ts', '3gp']
export const AUDIO_EXT = ['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg', 'wma', 'opus', 'amr']
export const TEXT_EXT = ['txt', 'md', 'csv', 'log', 'json', 'xml', 'yml', 'yaml', 'ini', 'html', 'css', 'js', 'ts', 'py', 'java', 'c', 'cpp', 'sql', 'srt', 'smi']

export const TOOLS: ToolMeta[] = [
  { id: 'capture', cat: 'screen', name: '화면 캡처', desc: '영역·창·전체를 찍고 화살표, 모자이크를 그려 넣어요', icon: 'Crop', words: '스크린샷 screenshot 캡쳐 찍기 모자이크 화살표 편집 그림', accepts: IMAGE_EXT, dropLabel: '그림 위에 표시하기' },
  { id: 'recorder', cat: 'screen', name: '화면 녹화', desc: '화면이나 창을 소리와 함께 MP4·GIF로 담아요', icon: 'Video', words: '녹화 record 동영상 강의 gif' },
  { id: 'ocr', cat: 'screen', name: '글자 추출', desc: '화면이나 그림 속 한글·영어를 글로 꺼내요', icon: 'ScanText', words: 'ocr 텍스트 인식 이미지 글씨 복사', accepts: IMAGE_EXT, dropLabel: '그림에서 글자 꺼내기' },
  { id: 'picker', cat: 'screen', name: '색 뽑기', desc: '화면 어디든 찍어 색상 코드를 얻고 명암비를 봐요', icon: 'Pipette', words: '컬러 color 스포이드 hex rgb 팔레트 대비' },
  { id: 'measure', cat: 'screen', name: '화면 자', desc: '두 점 사이나 영역의 픽셀 크기를 재요', icon: 'Ruler', words: '측정 길이 픽셀 ruler 크기' },

  { id: 'rename', cat: 'file', name: '이름 한꺼번에 바꾸기', desc: '규칙을 쌓아 수백 개 파일 이름을 바꾸고, 되돌려요', icon: 'TextCursorInput', words: 'rename 일괄 변경 번호 자소분리 맥 파일명', accepts: ['*'], dropLabel: '이름 바꾸기' },
  { id: 'duplicates', cat: 'file', name: '중복 파일 찾기', desc: '내용이 똑같은 파일을 찾아 휴지통으로 보내요', icon: 'Files', words: 'duplicate 같은 파일 용량 정리', accepts: ['dir'], dropLabel: '중복 파일 찾기' },
  { id: 'disk', cat: 'file', name: '용량 분석', desc: '어느 폴더가 자리를 차지하는지 지도로 봐요', icon: 'ChartNoAxesGantt', words: 'disk 디스크 공간 하드 큰 파일 treemap', accepts: ['dir'], dropLabel: '용량 살펴보기' },
  { id: 'organize', cat: 'file', name: '폴더 정리', desc: '다운로드 폴더를 종류나 날짜별로 나눠 담아요', icon: 'FolderTree', words: 'organize 다운로드 분류 자동', accepts: ['dir'], dropLabel: '종류별로 나눠 담기' },
  { id: 'zip', cat: 'file', name: '압축·풀기', desc: '한글 이름이 깨지는 ZIP도 제대로 풀어요', icon: 'FileArchive', words: 'zip 압축 풀기 깨진 한글 cp949', accepts: ['*', 'dir'], dropLabel: 'ZIP으로 묶기' },
  { id: 'lock', cat: 'file', name: '파일 잠그기', desc: '비밀번호로 파일을 암호화해요(AES-256)', icon: 'FileLock2', words: 'encrypt 암호화 비밀번호 보안 복호화', accepts: ['*'], dropLabel: '비밀번호로 잠그기' },
  { id: 'hash', cat: 'file', name: '파일 지문', desc: 'SHA-256 등으로 내려받은 파일이 온전한지 확인해요', icon: 'Fingerprint', words: 'hash 해시 checksum md5 sha 무결성', accepts: ['*'], dropLabel: '해시값 확인하기' },
  { id: 'cleaner', cat: 'file', name: '임시 파일 청소', desc: '임시 폴더, 브라우저 캐시, 휴지통을 비워요', icon: 'Brush', words: 'clean 정리 캐시 temp 휴지통 최적화' },

  { id: 'image', cat: 'media', name: '이미지 변환·압축', desc: '크기, 용량, 형식을 한꺼번에 바꿔요. 아이폰 HEIC도 돼요', icon: 'ImageDown', words: 'convert resize 리사이즈 heic jpg png webp avif ico 증명사진 용량 줄이기', accepts: IMAGE_EXT, dropLabel: '형식·크기 바꾸기' },
  { id: 'pdf', cat: 'media', name: 'PDF 편집', desc: '합치고, 나누고, 돌리고, 쪽 순서를 바꿔요', icon: 'BookCopy', words: 'pdf 합치기 병합 나누기 분할 회전 삭제 merge split', accepts: ['pdf', ...IMAGE_EXT], dropLabel: 'PDF 쪽 편집하기' },
  { id: 'pdfimage', cat: 'media', name: 'PDF → 그림', desc: 'PDF의 쪽을 PNG·JPG로 뽑아요', icon: 'FileImage', words: 'pdf 이미지 변환 jpg png', accepts: ['pdf'], dropLabel: '쪽마다 그림으로 뽑기' },
  { id: 'video', cat: 'media', name: '동영상 줄이기·변환', desc: '자르고, 용량을 맞추고, GIF나 소리로 바꿔요', icon: 'Clapperboard', words: 'video 압축 mp4 gif mp3 음원 추출 자르기 카톡 디스코드 ffmpeg 오디오', accepts: [...VIDEO_EXT, ...AUDIO_EXT], dropLabel: '줄이거나 변환하기' },
  { id: 'voice', cat: 'media', name: '녹음', desc: '마이크 소리를 MP3·WAV로 저장해요', icon: 'Mic', words: 'record 마이크 음성 메모 mp3' },
  { id: 'qr', cat: 'media', name: 'QR 코드', desc: '링크·와이파이·연락처 QR을 만들고 읽어요', icon: 'QrCode', words: 'qrcode 와이파이 큐알 스캔', accepts: IMAGE_EXT, dropLabel: '그림 속 QR 읽기' },

  { id: 'clipboard', cat: 'text', name: '클립보드 기록', desc: '복사한 글과 그림을 모아 두고 다시 꺼내 써요', icon: 'ClipboardList', words: 'clipboard 복사 붙여넣기 히스토리' },
  { id: 'notes', cat: 'text', name: '메모', desc: '적어 두고, 바탕화면에 붙이는 메모', icon: 'StickyNote', words: 'memo 스티커 포스트잇 노트 할일' },
  { id: 'snippets', cat: 'text', name: '상용구', desc: '자주 쓰는 글을 실행기에서 바로 붙여 넣어요', icon: 'TextQuote', words: 'snippet 템플릿 인사말 계좌 주소 자동완성' },
  { id: 'count', cat: 'text', name: '글자 수 세기', desc: '공백 포함·제외, 바이트, 원고지 장수까지', icon: 'LetterText', words: '자소서 자기소개서 바이트 원고지 count', accepts: ['txt', 'md'], dropLabel: '글자 수 세기' },
  { id: 'hangul', cat: 'text', name: '한/영 바로잡기', desc: 'dkssud → 안녕. 이름 로마자, 금액 한글 표기도', icon: 'Languages', words: '한영 변환 오타 영타 로마자 이름 여권 금액 숫자' },
  { id: 'clean', cat: 'text', name: '글 정리', desc: '줄바꿈 잇기, 중복 줄 지우기, 정렬 등 30가지', icon: 'WandSparkles', words: 'trim 정렬 sort 대문자 소문자 공백 빈줄 pdf 줄바꿈', accepts: ['txt', 'csv', 'log'], dropLabel: '글 정리하기' },
  { id: 'diff', cat: 'text', name: '글 비교', desc: '두 글에서 달라진 곳을 짚어 줘요', icon: 'FileDiff', words: 'diff compare 차이 계약서', accepts: TEXT_EXT, dropLabel: '다른 파일과 비교하기' },
  { id: 'markdown', cat: 'text', name: '마크다운 편집기', desc: '쓰면서 보고 HTML·PDF로 내보내요', icon: 'FilePenLine', words: 'markdown md 문서 readme', accepts: ['md', 'txt'], dropLabel: '마크다운으로 열기' },

  { id: 'calc', cat: 'calc', name: '계산기', desc: '적는 대로 계산돼요. 변수, 단위, 만·억도 알아들어요', icon: 'Calculator', words: 'calculator 계산 수식 퍼센트' },
  { id: 'units', cat: 'calc', name: '단위 변환', desc: '평·근·돈부터 화씨, 인치, 기가비트까지', icon: 'Scale', words: 'unit 평 제곱미터 인치 파운드 온스 온도' },
  { id: 'currency', cat: 'calc', name: '환율', desc: '오늘 환율로 여러 통화를 한꺼번에 봐요', icon: 'Coins', words: 'currency 달러 엔 유로 위안 환전' },
  { id: 'date', cat: 'calc', name: '날짜 계산', desc: 'D-day, 만 나이, 근무일, 음력, 공휴일', icon: 'CalendarDays', words: 'dday 디데이 나이 음력 양력 근무일 영업일 기념일 띠' },
  { id: 'money', cat: 'calc', name: '월급·대출·저축', desc: '실수령액, 이자, 퇴직금, 부가세를 계산해요', icon: 'WalletMinimal', words: '연봉 실수령 4대보험 시급 주휴수당 최저임금 대출 적금 예금 이자 퇴직금 부가세 vat' },
  { id: 'draw', cat: 'calc', name: '뽑기·사다리', desc: '사다리 타기, 룰렛, 순서와 팀 정하기', icon: 'Dices', words: '사다리타기 룰렛 추첨 제비 팀 나누기 랜덤 점심' },

  { id: 'timer', cat: 'time', name: '타이머', desc: '타이머 여러 개, 스톱워치, 뽀모도로', icon: 'Timer', words: 'timer 스톱워치 집중 공부 포모도로 라면' },
  { id: 'alarm', cat: 'time', name: '알림', desc: '정한 시각과 요일에 알려 줘요', icon: 'AlarmClock', words: 'alarm 알람 리마인더 약 회의' },
  { id: 'world', cat: 'time', name: '세계 시간', desc: '도시별 시각을 맞춰 회의 시간을 잡아요', icon: 'Globe', words: 'timezone 시차 뉴욕 런던 회의' },

  { id: 'monitor', cat: 'system', name: 'PC 상태', desc: 'CPU·메모리·네트워크를 보고 무거운 프로그램을 꺼요', icon: 'Activity', words: 'monitor 작업관리자 프로세스 메모리 cpu 느림' },
  { id: 'specs', cat: 'system', name: 'PC 사양', desc: '중고 거래나 문의에 붙여 넣을 사양을 정리해 줘요', icon: 'Cpu', words: 'spec 그래픽카드 메인보드 램 윈도우 버전' },
  { id: 'power', cat: 'system', name: '절전 방지·예약 종료', desc: '화면이 꺼지지 않게 하거나 시간 맞춰 끄기', icon: 'Coffee', words: 'caffeine 카페인 잠자기 종료 shutdown 예약 절전' },
  { id: 'window', cat: 'system', name: '창 다루기', desc: '항상 위, 투명도, 화면 나누기 배치', icon: 'AppWindow', words: 'window always on top 고정 분할 투명 배치' },
  { id: 'clicker', cat: 'system', name: '자동 클릭', desc: '정한 간격으로 클릭하거나 키를 눌러요', icon: 'MousePointerClick', words: 'auto clicker 매크로 반복 마우스 오토' },
  { id: 'startup', cat: 'system', name: '시작 프로그램', desc: '켤 때 같이 뜨는 프로그램을 골라요', icon: 'Rocket', words: 'startup 부팅 자동실행 느림' },
  { id: 'network', cat: 'system', name: '네트워크 점검', desc: '내 IP, 핑, 포트, DNS, 저장된 와이파이 비밀번호', icon: 'Network', words: 'ip ping wifi 와이파이 비번 포트 dns 인터넷' },

  { id: 'json', cat: 'dev', name: 'JSON·CSV', desc: '정리, 오류 위치, CSV·YAML·타입 변환', icon: 'Braces', words: 'json format csv yaml typescript 정렬 엑셀', accepts: ['json', 'csv', 'yml', 'yaml'], dropLabel: '정리하고 변환하기' },
  { id: 'encode', cat: 'dev', name: '인코딩', desc: 'Base64, URL, 유니코드, 해시, JWT 열어 보기', icon: 'Binary', words: 'base64 url encode decode jwt html 유니코드 md5 sha hmac' },
  { id: 'regex', cat: 'dev', name: '정규식', desc: '맞는 곳을 바로 보며 시험하고 바꿔요', icon: 'Regex', words: 'regex regexp 정규표현식 패턴' },
  { id: 'when', cat: 'dev', name: '타임스탬프·cron', desc: '유닉스 시각 변환과 cron 풀이', icon: 'CalendarClock', words: 'unix timestamp epoch cron 크론탭 스케줄 iso8601' },
  { id: 'http', cat: 'dev', name: 'API 요청', desc: '요청을 보내고 응답을 살펴봐요', icon: 'Send', words: 'http rest postman curl get post 테스트' },
  { id: 'password', cat: 'dev', name: '비밀번호·UUID', desc: '강한 비밀번호, 외우기 쉬운 암호, UUID를 만들어요', icon: 'KeyRound', words: 'password generator 암호 생성 uuid guid 강도' },
]
export const toolById = (id: string) => TOOLS.find((t) => t.id === id)

export function toolsFor(ext: string, isDir: boolean): ToolMeta[] {
  return TOOLS.filter((t) => t.accepts?.some((a) => (isDir ? a === 'dir' : a === ext)))
    .concat(isDir ? [] : TOOLS.filter((t) => t.accepts?.includes('*') && !t.accepts.includes(ext)))
}

export type HotkeyId = 'launcher' | 'capture' | 'captureFull' | 'ocr' | 'picker' | 'clipboard' | 'note' | 'clicker' | 'pinWindow'
export const HOTKEYS: { id: HotkeyId; name: string; def: string }[] = [
  { id: 'launcher', name: '실행기 열기', def: 'Alt+Space' },
  { id: 'capture', name: '영역 캡처', def: 'Ctrl+Shift+1' },
  { id: 'captureFull', name: '전체 화면 캡처', def: 'Ctrl+Shift+2' },
  { id: 'ocr', name: '화면 글자 추출', def: 'Ctrl+Shift+3' },
  { id: 'picker', name: '화면 색 뽑기', def: 'Ctrl+Shift+4' },
  { id: 'clipboard', name: '클립보드 기록 열기', def: 'Ctrl+Shift+V' },
  { id: 'note', name: '새 메모 붙이기', def: 'Ctrl+Shift+N' },
  { id: 'pinWindow', name: '지금 창 항상 위에 두기', def: 'Ctrl+Shift+T' },
  { id: 'clicker', name: '자동 클릭 켜고 끄기', def: 'F8' },
]
