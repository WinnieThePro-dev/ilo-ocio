export const TRANSLATIONS = {
  en: {
    // Entry / Intro
    tapToEnter: 'TAP TO PLAY',
    tapToEnterSub: 'Turn your sound on for the best experience!',
    soundReady: 'Music & SFX On',
    replayIntro: 'Replay Intro',

    // Home buttons
    start: 'START',
    about: 'ABOUT',
    settings: 'SETTINGS',
    tagline: '2–8 Player Family Party Game',

    // Settings
    settingsTitle: 'SETTINGS',
    language: 'Language',
    english: 'English',
    korean: '한국어',
    music: 'Music',
    voice: 'Voice',
    sfx: 'Sound Effects',
    on: 'ON',
    off: 'OFF',
    close: 'DONE',

    // About
    aboutTitle: 'ABOUT',
    aboutGameHeading: 'What is ilo ocio?',
    aboutGameBody:
      'ilo ocio combines the Finnish word "ilo" (joy & happiness) with the Spanish word "ocio" (leisure & play) — and sounds just like the warm Korean invitation "일로 오시오" ("Come on over!"). It is a 2–8 player local family party game where everyone scans the QR code to turn their phone into a smooth wireless trackpad.',
    tvNavHint: 'Arrow Keys / Remote to move  •  Enter to select',
    aboutModesLabel: 'Upcoming party modes',
    aboutModes: ['Rhythm', '4D', 'Mafia', 'Reaction', 'Drawing', '+ More'],
    aboutCreatorHeading: 'Made by',
    aboutCreatorBio:
      'Built for family nights, laughter, and bringing everyone around one screen. Thank you so much for playing!',
    feedbackBtn: 'Report Bug / Send Feedback',
    feedbackTitle: 'Send Feedback',
    feedbackHint: 'Spot a bug or have a fun game idea? Send it straight over in one tap!',
    feedbackTags: {
      bug: 'Bug',
      idea: 'Idea',
      love: 'Love it',
      other: 'Other',
    },
    feedbackPlaceholder: 'Tell us what happened or what you’d love to see...',
    feedbackContactPlaceholder: 'Your name or email (optional)',
    feedbackSend: 'Send Automatically',
    feedbackSending: 'Sending...',
    feedbackSentTitle: 'Thank you!',
    feedbackSentBody: 'Your message was sent automatically. We really appreciate it!',
    feedbackDemoBody:
      'Your message is saved! (Tip: add your email or Formspree link in src/config.js to receive emails automatically.)',
    feedbackCopy: 'Copy Message',
    feedbackCopied: 'Copied!',
    feedbackEmailApp: 'Open Email App',
    feedbackBack: 'Back',
    feedbackRequired: 'Please write a short message first.',

    // Lobby
    back: 'HOME',
    lobbyTitle: 'JOIN THE PARTY',
    scanTitle: 'Scan with your phone!',
    scanSub: 'Point your phone camera at the QR code to join!',
    roomCode: 'ROOM CODE',
    copyLink: 'Copy Link',
    linkCopied: 'Copied!',
    openTestPhone: 'Open Test Phone',
    colorsTitle: 'Pick Your Color',
    colorsSub: 'Use your phone trackpad to tap any open color!',
    taken: 'TAKEN',
    playersJoined: 'Players',
    waitingPlayers: 'Waiting for players to scan in...',
    noColorYet: 'Picking color...',
    needMorePlayers: 'Need at least 2 players to start!',
    readyToStart: 'Ready! Leader or host can start',
    startGame: 'START GAME',
    crownLeader: 'Leader',

    // Ready Screen (no mini-games built yet!)
    readyBadge: 'LOBBY READY',
    readyTitle: 'Everyone is here!',
    readyBody:
      'Your squad is locked in and ready to play! Mini-games (Rhythm, 4D, Mafia, Reaction, Drawing & more) will live right here next.',
    readyBackLobby: 'Back to Lobby',
    readyBackHome: 'Home Screen',

    // Phone Controller
    phoneSubtitle: 'Party Controller',
    nicknameLabel: 'Your Nickname (English)',
    nicknamePlaceholder: 'e.g. Alex, Momo, Dad',
    nicknameHint: 'English letters & numbers only (max 12)',
    nicknameErrorEmpty: 'Please enter a nickname!',
    nicknameErrorEnglish: 'English letters, numbers, or spaces only.',
    nicknameErrorLong: 'Max 12 characters.',
    roomNotFound: 'Room not found. Please scan the QR code again.',
    roomFull: 'This party is full (max 8 players)!',
    joinBtn: 'JOIN PARTY',
    trackpadHint: 'Slide like a Mac trackpad • Tap to click',
    tapLabel: 'TAP',
    clickBtn: 'CLICK',
    pickColorPrompt: 'Tap a color on the TV!',
    youAreCrown: 'You hold the crown!',
    giveCrown: 'Give Crown',
    crownModalTitle: 'Give the Crown',
    crownModalSub: 'Choose who controls the game next:',
    crownNoOthers: 'Wait for another player to join first!',
    crownConfirmTitle: 'Pass the Crown?',
    crownConfirmBody: 'Hand over control to {name}?',
    confirm: 'Yes, Pass It',
    cancel: 'Cancel',
    colorTakenToast: 'Taken by {name}!',
    crownReceivedToast: 'You have the crown now!',
    crownPassedToast: 'Crown passed to {name}',
    startedToast: 'Game started!',
    waitingLeader: 'Waiting for {name} to start...',
    portraitTitle: 'Turn your phone upright!',
    portraitSub: 'This controller stays in portrait mode so your trackpad feels great.',
    reconnecting: 'Reconnecting...',
    playerBadge: 'P{n}',
  },

  ko: {
    // Entry / Intro
    tapToEnter: '터치하여 시작',
    tapToEnterSub: '소리를 켜면 더 재밌어요!',
    soundReady: '음악 & 효과음 ON',
    replayIntro: '인트로 다시보기',

    // Home buttons
    start: '시작하기',
    about: '소개',
    settings: '설정',
    tagline: '2–8인 가족 파티 게임',

    // Settings
    settingsTitle: '설정',
    language: '언어',
    english: 'English',
    korean: '한국어',
    music: '배경음악',
    voice: '목소리',
    sfx: '효과음',
    on: '켜짐',
    off: '꺼짐',
    close: '완료',

    // About
    aboutTitle: '소개',
    aboutGameHeading: 'ilo ocio(일로 오시오)는?',
    aboutGameBody:
      'ilo ocio는 핀란드어 "ilo"(기쁨·즐거움·행복)와 스페인어 "ocio"(여가·취미·오락)를 합친 이름으로, 정겨운 우리말 "일로 오시오!"처럼 발음돼요. 2명에서 8명이 모여 스마트폰으로 QR 코드를 스캔하고 무선 트랙패드로 함께 즐기는 신나는 가족 파티 게임이에요!',
    tvNavHint: '방향키 / 리모컨으로 이동  •  Enter 선택',
    aboutModesLabel: '곧 추가될 게임 장르',
    aboutModes: ['리듬', '4D', '마피아', '순발력', '그림 그리기', '+ 더 많은 게임'],
    aboutCreatorHeading: '만든 사람',
    aboutCreatorBio:
      '온 가족이 한 화면 앞에 모여 실컷 웃을 수 있게 만들었어요. 플레이해 주셔서 정말 감사해요!',
    feedbackBtn: '버그 제보 / 의견 보내기',
    feedbackTitle: '의견 보내기',
    feedbackHint: '버그를 찾았거나 재밌는 아이디어가 있나요? 한 번에 바로 보내주세요!',
    feedbackTags: {
      bug: '버그 제보',
      idea: '아이디어',
      love: '응원해요',
      other: '기타',
    },
    feedbackPlaceholder: '어떤 문제가 있었는지, 또는 바라는 점을 자유롭게 적어주세요...',
    feedbackContactPlaceholder: '이름 또는 이메일 (선택사항)',
    feedbackSend: '자동으로 보내기',
    feedbackSending: '보내는 중...',
    feedbackSentTitle: '고마워요!',
    feedbackSentBody: '소중한 의견이 자동으로 전송되었어요!',
    feedbackDemoBody:
      '메시지가 저장되었어요! (팁: src/config.js에 이메일이나 Formspree 주소를 넣으면 실제 메일로 자동 전송돼요.)',
    feedbackCopy: '내용 복사',
    feedbackCopied: '복사됨!',
    feedbackEmailApp: '메일 앱으로 열기',
    feedbackBack: '뒤로',
    feedbackRequired: '먼저 짧은 내용을 적어주세요.',

    // Lobby
    back: '홈으로',
    lobbyTitle: '다 같이 모이세요!',
    scanTitle: '스마트폰으로 스캔하세요!',
    scanSub: '스마트폰 카메라로 QR 코드를 비춰 바로 입장하세요!',
    roomCode: '방 코드',
    copyLink: '링크 복사',
    linkCopied: '복사됨!',
    openTestPhone: '테스트 폰 열기',
    colorsTitle: '색상을 골라주세요',
    colorsSub: '폰 트랙패드로 원하는 색을 톡 눌러보세요!',
    taken: '선택됨',
    playersJoined: '참여 인원',
    waitingPlayers: 'QR 코드를 스캔해서 들어와 주세요...',
    noColorYet: '색상 고르는 중...',
    needMorePlayers: '최소 2명이 모여야 시작할 수 있어요!',
    readyToStart: '준비 완료! 방장이 시작할 수 있어요',
    startGame: '게임 시작',
    crownLeader: '방장',

    // Ready Screen
    readyBadge: '파티 준비 완료',
    readyTitle: '모두 모였어요!',
    readyBody:
      '플레이어들이 완벽하게 준비되었어요! 곧 여기에 리듬, 4D, 마피아, 순발력, 그림 그리기 등 다양한 미니게임이 추가될 거예요.',
    readyBackLobby: '로비로 돌아가기',
    readyBackHome: '홈 화면으로',

    // Phone Controller
    phoneSubtitle: '파티 컨트롤러',
    nicknameLabel: '닉네임 (영문)',
    nicknamePlaceholder: '예: Alex, Momo, Dad',
    nicknameHint: '영어 알파벳과 숫자만 사용 가능 (최대 12자)',
    nicknameErrorEmpty: '닉네임을 입력해 주세요!',
    nicknameErrorEnglish: '영어 알파벳, 숫자, 띄어쓰기만 가능해요.',
    nicknameErrorLong: '최대 12자까지 입력할 수 있어요.',
    roomNotFound: '방을 찾을 수 없어요. QR 코드를 다시 스캔해 주세요.',
    roomFull: '인원이 꽉 찼어요 (최대 8명)!',
    joinBtn: '입장하기',
    trackpadHint: '맥북 트랙패드처럼 밀어서 이동 • 톡 탭해서 클릭',
    tapLabel: '탭',
    clickBtn: '클릭',
    pickColorPrompt: '큰 화면에서 색상을 톡 골라보세요!',
    youAreCrown: '지금 방장이에요!',
    giveCrown: '왕관 넘기기',
    crownModalTitle: '왕관 넘기기',
    crownModalSub: '다음 방장을 선택해 주세요:',
    crownNoOthers: '다른 플레이어가 들어오면 넘길 수 있어요!',
    crownConfirmTitle: '왕관을 넘길까요?',
    crownConfirmBody: '{name}님에게 방장 권한을 넘길까요?',
    confirm: '네, 넘길래요',
    cancel: '취소',
    colorTakenToast: '{name}님이 이미 선택했어요!',
    crownReceivedToast: '왕관을 받았어요! 이제 방장이에요!',
    crownPassedToast: '{name}님에게 왕관을 넘겼어요',
    startedToast: '게임이 시작되었어요!',
    waitingLeader: '{name}님이 시작하길 기다리는 중...',
    portraitTitle: '휴대폰을 세로로 돌려주세요!',
    portraitSub: '트랙패드를 편하게 쓸 수 있도록 세로 화면으로 고정되어 있어요.',
    reconnecting: '다시 연결 중...',
    playerBadge: 'P{n}',
  },
};

export function createTranslator(lang = 'en') {
  const dict = TRANSLATIONS[lang] || TRANSLATIONS.en;
  const fallback = TRANSLATIONS.en;
  return function t(key, vars = {}) {
    let val = dict[key] !== undefined ? dict[key] : fallback[key];
    if (typeof val === 'string') {
      return val.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : ''));
    }
    return val;
  };
}
