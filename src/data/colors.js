// Exact 12 player colors extracted from ilo_ocio.pdf (3 rows × 4 columns)
// Eyes match the PDF: solid #000000 round off-center dots on every color!
export const PLAYER_COLORS = [
  // Row 1 — the 4 hero mascot/logo colors
  { index: 0, id: 'orange',   hex: '#F5831F', light: '#FFB56B', dark: '#C05E0B', text: '#000000', eye: '#000000', en: 'Orange',   ko: '오렌지',   eyeTilt: -12 },
  { index: 1, id: 'pink',     hex: '#EF477A', light: '#FF8AB0', dark: '#B92453', text: '#FFFFFF', eye: '#000000', en: 'Pink',     ko: '핑크',     eyeTilt: -8  },
  { index: 2, id: 'blue',     hex: '#4F66B0', light: '#8398DA', dark: '#304380', text: '#FFFFFF', eye: '#000000', en: 'Blue',     ko: '블루',     eyeTilt: -14 },
  { index: 3, id: 'mint',     hex: '#7AC79B', light: '#B0E6C7', dark: '#489368', text: '#000000', eye: '#000000', en: 'Mint',     ko: '민트',     eyeTilt: -10 },

  // Row 2
  { index: 4, id: 'yellow',   hex: '#FEEC1E', light: '#FFF578', dark: '#C4B300', text: '#000000', eye: '#000000', en: 'Yellow',   ko: '옐로우',   eyeTilt: -11 },
  { index: 5, id: 'silver',   hex: '#CECECE', light: '#EAEAEA', dark: '#929292', text: '#000000', eye: '#000000', en: 'Silver',   ko: '실버',     eyeTilt: -13 },
  { index: 6, id: 'lavender', hex: '#DAADFF', light: '#EBD3FF', dark: '#9B6DC4', text: '#000000', eye: '#000000', en: 'Lavender', ko: '라벤더',   eyeTilt: -9  },
  { index: 7, id: 'aqua',     hex: '#8AFAFF', light: '#C8FCFF', dark: '#3EB8BF', text: '#000000', eye: '#000000', en: 'Aqua',     ko: '아쿠아',   eyeTilt: -14 },

  // Row 3 (exact PDF uses #000000 eyes on all 12!)
  { index: 8,  id: 'charcoal', hex: '#464646', light: '#7A7A7A', dark: '#1F1F1F', text: '#FFFFFF', eye: '#000000', en: 'Charcoal', ko: '차콜',   eyeTilt: -12 },
  { index: 9,  id: 'brown',    hex: '#573300', light: '#8A5C1F', dark: '#331D00', text: '#FFFFFF', eye: '#000000', en: 'Brown',    ko: '브라운', eyeTilt: -10 },
  { index: 10, id: 'forest',   hex: '#003300', light: '#2D6E2D', dark: '#001A00', text: '#FFFFFF', eye: '#000000', en: 'Forest',   ko: '포레스트', eyeTilt: -14 },
  { index: 11, id: 'purple',   hex: '#530084', light: '#8B33BE', dark: '#2E004A', text: '#FFFFFF', eye: '#000000', en: 'Purple',   ko: '퍼플',   eyeTilt: -11 },
];

export const HERO_BALL_COLORS = {
  orange: '#F5831F',
  pink: '#EF477A',
  blue: '#4F66B0',
  mint: '#7AC79B',
};

export function getPlayerColor(index) {
  if (index === null || index === undefined || index < 0 || index >= PLAYER_COLORS.length) {
    return null;
  }
  return PLAYER_COLORS[index];
}
