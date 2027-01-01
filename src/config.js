// Easy-to-edit project configuration for ilo ocio!
export const APP_CONFIG = {
  appName: 'ilo ocio',
  koreanPronunciation: '일로 오시오',
  version: '0.1.0',
  maxPlayers: 8,
  minPlayersToStart: 2,

  // Creator info shown inside the About modal — customize anytime!
  creator: {
    name: 'WinnieThePro',
    handle: '@WinnieThePro-dev',
    githubUrl: 'https://github.com/WinnieThePro-dev/ilo-ocio',
    // Set your real email address here to enable 1-click mailto fallback
    email: '',
  },

  // Automatic feedback/bug email endpoint (e.g. Formspree URL like 'https://formspree.io/f/xxxxxxx')
  // Once set, clicking "Send" in About -> Feedback delivers emails automatically with zero backend!
  // You can also set the FORMSPREE_ENDPOINT env var when running server.js.
  feedbackEndpoint: '',
};
