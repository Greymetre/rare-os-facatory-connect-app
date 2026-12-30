// Every value here is copied from the v16.14 prototype's own stylesheet
// (`_working/v16_14_shopfloor_17Nov2026/source/shopfloor_ui.js`, the `#sf-shell` block), not
// chosen again. The client approved that screen; the app is meant to be the same screen on a
// device, so a colour or a size invented here would be a quiet redesign of something already
// agreed. When the prototype and this file disagree, the prototype is right.

export const colour = {
  ink: '#192d3d', // #sf-shell colour
  page: '#f1f4f5', // #sf-shell background
  header: '#172c40', // .sf-header
  headerText: '#ffffff',
  small: '#637582', // #sf-shell small
  muted: '#617382', // .sf-muted
  line: '#dce2e5', // .sf-card border
  field: '#c7d1d8', // input border
  fieldInk: '#1b3143',
  button: '#ffffff', // .sf-button background
  buttonInk: '#20364a',
  buttonLine: '#cad3da',
  primary: '#1d7958', // .sf-button.primary and the login wordmark
  danger: '#b83928', // .sf-button.danger
  active: '#38566c', // .sf-button.active
  selected: '#fff8e8', // .sf-button.selected
  selectedLine: '#d79a3c',
  banner: '#fff5de', // .sf-banner
  bannerLine: '#e1cfa5',
  focus: '#e6a349', // focus-visible outline
  done: '#e9edef', // .sf-jobs button.done
  doneInk: '#6c7780',
  note: '#edf3f6', // .sf-note
  scan: '#e9eff1', // .sf-scan
  feedback: '#267256', // .sf-feedback
  errorBack: '#fde4df', // .sf-error
  errorInk: '#982c1f',
  tableHead: '#edf2f5',
  planAction: '#edf5f0', // .sf-plan-actions
} as const;

// .sf-pill and its three states.
export const pill = {
  neutral: { back: '#e9edf0', ink: colour.ink },
  green: { back: '#dcf3e7', ink: '#1a684d' },
  red: { back: '#fde4df', ink: '#a33022' },
  amber: { back: '#fff0ce', ink: '#8d5b12' },
} as const;

export const text = {
  base: 15, // #sf-shell font
  lineHeight: 1.45,
  h1: 28,
  h2: 19,
  h3: 17,
  small: 11, // letter-spacing 1, uppercase in use
  minor: 12,
  qty: 28, // .sf-qty input
  kpi: 29, // .sf-kpis strong
  big: 18, // .sf-button.big
} as const;

// A floor button is pressed with a gloved hand: 48 is the prototype's own minimum, 58 for the
// one button that commits the entry. Never shrink these to fit a phone -- wrap instead.
export const size = {
  tap: 48, // .sf-button min-height, and every input
  tapBig: 58, // .sf-button.big
  radius: 9, // .sf-button
  radiusCard: 12, // .sf-card
  radiusField: 7, // input
  radiusPill: 18,
  gap: 10, // .sf-machines, .sf-jobs
  gapWide: 20, // .sf-columns
  cardPad: 20,
  pagePadX: 28, // .sf-main
  pagePadY: 20,
  headerMin: 76, // .sf-header
  scanBox: 65, // .sf-scan
  tileMin: 145, // .sf-machines button min-width
} as const;

// The prototype is a 1280-wide tablet page: two columns side by side, four floor cards a row,
// five KPI boxes a row. A phone cannot hold that, and squeezing it is how a floor screen stops
// being readable. One number decides it everywhere, so no screen invents its own breakpoint.
export const WIDE_AT = 700;
export const columnsFor = (width: number, wide: number, narrow = 1) =>
  width >= WIDE_AT ? wide : narrow;
