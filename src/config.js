// Easy-to-edit project configuration for ilo ocio!
export const APP_CONFIG = {
  appName: 'ilo ocio',
  koreanPronunciation: '일로 오시오',
  version: '0.1.0',
  maxPlayers: 8,
  minPlayersToStart: 2,

  // Creator info shown inside the About modal — customize anytime!
  creator: {
    name: 'Win Kim',
    handle: '@WinnieThePro-dev',
    githubUrl: 'https://github.com/WinnieThePro-dev/ilo-ocio',
    email: 'winkim08@gmail.com',
  },

  // Automatic feedback/bug email endpoint from Formspree (looks like 'https://formspree.io/f/abcd1234').
  // Once pasted here, clicking "Send Automatically" in About -> Feedback delivers emails straight to winkim08@gmail.com!
  // You can also set the FORMSPREE_ENDPOINT env var when running server.js.
  feedbackEndpoint: 'https://formspree.io/f/xkjbeegg',

  // Set to true if you drop custom MP3 files into public/audio/ (bgm-home.mp3, bgm-lobby.mp3, voice-intro.mp3, etc.)
  // Leaving this false keeps the browser console completely clean while using procedural Web Audio!
  useCustomAudioFiles: false,
};
