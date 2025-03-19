import type { ITheme } from '@xterm/xterm';

const style = getComputedStyle(document.documentElement);
const cssVar = (token: string) => style.getPropertyValue(token) || undefined;

export function getTerminalTheme(overrides?: ITheme): ITheme {
  return {
    cursor: cssVar('--buildfriend-elements-terminal-cursorColor'),
    cursorAccent: cssVar('--buildfriend-elements-terminal-cursorColorAccent'),
    foreground: cssVar('--buildfriend-elements-terminal-textColor'),
    background: cssVar('--buildfriend-elements-terminal-backgroundColor'),
    selectionBackground: cssVar('--buildfriend-elements-terminal-selection-backgroundColor'),
    selectionForeground: cssVar('--buildfriend-elements-terminal-selection-textColor'),
    selectionInactiveBackground: cssVar('--buildfriend-elements-terminal-selection-backgroundColorInactive'),

    // ansi escape code colors
    black: cssVar('--buildfriend-elements-terminal-color-black'),
    red: cssVar('--buildfriend-elements-terminal-color-red'),
    green: cssVar('--buildfriend-elements-terminal-color-green'),
    yellow: cssVar('--buildfriend-elements-terminal-color-yellow'),
    blue: cssVar('--buildfriend-elements-terminal-color-blue'),
    magenta: cssVar('--buildfriend-elements-terminal-color-magenta'),
    cyan: cssVar('--buildfriend-elements-terminal-color-cyan'),
    white: cssVar('--buildfriend-elements-terminal-color-white'),
    brightBlack: cssVar('--buildfriend-elements-terminal-color-brightBlack'),
    brightRed: cssVar('--buildfriend-elements-terminal-color-brightRed'),
    brightGreen: cssVar('--buildfriend-elements-terminal-color-brightGreen'),
    brightYellow: cssVar('--buildfriend-elements-terminal-color-brightYellow'),
    brightBlue: cssVar('--buildfriend-elements-terminal-color-brightBlue'),
    brightMagenta: cssVar('--buildfriend-elements-terminal-color-brightMagenta'),
    brightCyan: cssVar('--buildfriend-elements-terminal-color-brightCyan'),
    brightWhite: cssVar('--buildfriend-elements-terminal-color-brightWhite'),

    ...overrides,
  };
}
