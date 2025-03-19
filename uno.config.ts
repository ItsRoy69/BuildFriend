import { globSync } from 'fast-glob';
import fs from 'node:fs/promises';
import { basename } from 'node:path';
import { defineConfig, presetIcons, presetUno, transformerDirectives } from 'unocss';

const iconPaths = globSync('./icons/*.svg');

const collectionName = 'bolt';

const customIconCollection = iconPaths.reduce(
  (acc, iconPath) => {
    const [iconName] = basename(iconPath).split('.');

    acc[collectionName] ??= {};
    acc[collectionName][iconName] = async () => fs.readFile(iconPath, 'utf8');

    return acc;
  },
  {} as Record<string, Record<string, () => Promise<string>>>,
);

const BASE_COLORS = {
  white: '#FFFFFF',
  gray: {
    50: '#FAFAFA',
    100: '#F5F5F5',
    200: '#E5E5E5',
    300: '#D4D4D4',
    400: '#A3A3A3',
    500: '#737373',
    600: '#525252',
    700: '#404040',
    800: '#262626',
    900: '#171717',
    950: '#0A0A0A',
  },
  accent: {
    50: '#EEF9FF',
    100: '#D8F1FF',
    200: '#BAE7FF',
    300: '#8ADAFF',
    400: '#53C4FF',
    500: '#2BA6FF',
    600: '#1488FC',
    700: '#0D6FE8',
    800: '#1259BB',
    900: '#154E93',
    950: '#122F59',
  },
  green: {
    50: '#F0FDF4',
    100: '#DCFCE7',
    200: '#BBF7D0',
    300: '#86EFAC',
    400: '#4ADE80',
    500: '#22C55E',
    600: '#16A34A',
    700: '#15803D',
    800: '#166534',
    900: '#14532D',
    950: '#052E16',
  },
  orange: {
    50: '#FFFAEB',
    100: '#FEEFC7',
    200: '#FEDF89',
    300: '#FEC84B',
    400: '#FDB022',
    500: '#F79009',
    600: '#DC6803',
    700: '#B54708',
    800: '#93370D',
    900: '#792E0D',
  },
  red: {
    50: '#FEF2F2',
    100: '#FEE2E2',
    200: '#FECACA',
    300: '#FCA5A5',
    400: '#F87171',
    500: '#EF4444',
    600: '#DC2626',
    700: '#B91C1C',
    800: '#991B1B',
    900: '#7F1D1D',
    950: '#450A0A',
  },
};

const COLOR_PRIMITIVES = {
  ...BASE_COLORS,
  alpha: {
    white: generateAlphaPalette(BASE_COLORS.white),
    gray: generateAlphaPalette(BASE_COLORS.gray[900]),
    red: generateAlphaPalette(BASE_COLORS.red[500]),
    accent: generateAlphaPalette(BASE_COLORS.accent[500]),
  },
};

export default defineConfig({
  shortcuts: {
    'bolt-ease-cubic-bezier': 'ease-[cubic-bezier(0.4,0,0.2,1)]',
    'transition-theme': 'transition-[background-color,border-color,color] duration-150 bolt-ease-cubic-bezier',
    kdb: 'bg-bolt-elements-code-background text-buildfriend-elements-code-text py-1 px-1.5 rounded-md',
    'max-w-chat': 'max-w-[var(--chat-max-width)]',
  },
  rules: [
    /**
     * This shorthand doesn't exist in Tailwind and we overwrite it to avoid
     * any conflicts with minified CSS classes.
     */
    ['b', {}],
  ],
  theme: {
    colors: {
      ...COLOR_PRIMITIVES,
      bolt: {
        elements: {
          borderColor: 'var(--buildfriend-elements-borderColor)',
          borderColorActive: 'var(--buildfriend-elements-borderColorActive)',
          background: {
            depth: {
              1: 'var(--buildfriend-elements-bg-depth-1)',
              2: 'var(--buildfriend-elements-bg-depth-2)',
              3: 'var(--buildfriend-elements-bg-depth-3)',
              4: 'var(--buildfriend-elements-bg-depth-4)',
            },
          },
          textPrimary: 'var(--buildfriend-elements-textPrimary)',
          textSecondary: 'var(--buildfriend-elements-textSecondary)',
          textTertiary: 'var(--buildfriend-elements-textTertiary)',
          code: {
            background: 'var(--buildfriend-elements-code-background)',
            text: 'var(--buildfriend-elements-code-text)',
          },
          button: {
            primary: {
              background: 'var(--buildfriend-elements-button-primary-background)',
              backgroundHover: 'var(--buildfriend-elements-button-primary-backgroundHover)',
              text: 'var(--buildfriend-elements-button-primary-text)',
            },
            secondary: {
              background: 'var(--buildfriend-elements-button-secondary-background)',
              backgroundHover: 'var(--buildfriend-elements-button-secondary-backgroundHover)',
              text: 'var(--buildfriend-elements-button-secondary-text)',
            },
            danger: {
              background: 'var(--buildfriend-elements-button-danger-background)',
              backgroundHover: 'var(--buildfriend-elements-button-danger-backgroundHover)',
              text: 'var(--buildfriend-elements-button-danger-text)',
            },
          },
          item: {
            contentDefault: 'var(--buildfriend-elements-item-contentDefault)',
            contentActive: 'var(--buildfriend-elements-item-contentActive)',
            contentAccent: 'var(--buildfriend-elements-item-contentAccent)',
            contentDanger: 'var(--buildfriend-elements-item-contentDanger)',
            backgroundDefault: 'var(--buildfriend-elements-item-backgroundDefault)',
            backgroundActive: 'var(--buildfriend-elements-item-backgroundActive)',
            backgroundAccent: 'var(--buildfriend-elements-item-backgroundAccent)',
            backgroundDanger: 'var(--buildfriend-elements-item-backgroundDanger)',
          },
          actions: {
            background: 'var(--buildfriend-elements-actions-background)',
            code: {
              background: 'var(--buildfriend-elements-actions-code-background)',
            },
          },
          artifacts: {
            background: 'var(--buildfriend-elements-artifacts-background)',
            backgroundHover: 'var(--buildfriend-elements-artifacts-backgroundHover)',
            borderColor: 'var(--buildfriend-elements-artifacts-borderColor)',
            inlineCode: {
              background: 'var(--buildfriend-elements-artifacts-inlineCode-background)',
              text: 'var(--buildfriend-elements-artifacts-inlineCode-text)',
            },
          },
          messages: {
            background: 'var(--buildfriend-elements-messages-background)',
            linkColor: 'var(--buildfriend-elements-messages-linkColor)',
            code: {
              background: 'var(--buildfriend-elements-messages-code-background)',
            },
            inlineCode: {
              background: 'var(--buildfriend-elements-messages-inlineCode-background)',
              text: 'var(--buildfriend-elements-messages-inlineCode-text)',
            },
          },
          icon: {
            success: 'var(--buildfriend-elements-icon-success)',
            error: 'var(--buildfriend-elements-icon-error)',
            primary: 'var(--buildfriend-elements-icon-primary)',
            secondary: 'var(--buildfriend-elements-icon-secondary)',
            tertiary: 'var(--buildfriend-elements-icon-tertiary)',
          },
          preview: {
            addressBar: {
              background: 'var(--buildfriend-elements-preview-addressBar-background)',
              backgroundHover: 'var(--buildfriend-elements-preview-addressBar-backgroundHover)',
              backgroundActive: 'var(--buildfriend-elements-preview-addressBar-backgroundActive)',
              text: 'var(--buildfriend-elements-preview-addressBar-text)',
              textActive: 'var(--buildfriend-elements-preview-addressBar-textActive)',
            },
          },
          terminals: {
            background: 'var(--buildfriend-elements-terminals-background)',
            buttonBackground: 'var(--buildfriend-elements-terminals-buttonBackground)',
          },
          dividerColor: 'var(--buildfriend-elements-dividerColor)',
          loader: {
            background: 'var(--buildfriend-elements-loader-background)',
            progress: 'var(--buildfriend-elements-loader-progress)',
          },
          prompt: {
            background: 'var(--buildfriend-elements-prompt-background)',
          },
          sidebar: {
            dropdownShadow: 'var(--buildfriend-elements-sidebar-dropdownShadow)',
            buttonBackgroundDefault: 'var(--buildfriend-elements-sidebar-buttonBackgroundDefault)',
            buttonBackgroundHover: 'var(--buildfriend-elements-sidebar-buttonBackgroundHover)',
            buttonText: 'var(--buildfriend-elements-sidebar-buttonText)',
          },
          cta: {
            background: 'var(--buildfriend-elements-cta-background)',
            text: 'var(--buildfriend-elements-cta-text)',
          },
        },
      },
    },
  },
  transformers: [transformerDirectives()],
  presets: [
    presetUno({
      dark: {
        light: '[data-theme="light"]',
        dark: '[data-theme="dark"]',
      },
    }),
    presetIcons({
      warn: true,
      collections: {
        ...customIconCollection,
      },
    }),
  ],
});

/**
 * Generates an alpha palette for a given hex color.
 *
 * @param hex - The hex color code (without alpha) to generate the palette from.
 * @returns An object where keys are opacity percentages and values are hex colors with alpha.
 *
 * Example:
 *
 * ```
 * {
 *   '1': '#FFFFFF03',
 *   '2': '#FFFFFF05',
 *   '3': '#FFFFFF08',
 * }
 * ```
 */
function generateAlphaPalette(hex: string) {
  return [1, 2, 3, 4, 5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100].reduce(
    (acc, opacity) => {
      const alpha = Math.round((opacity / 100) * 255)
        .toString(16)
        .padStart(2, '0');

      acc[opacity] = `${hex}${alpha}`;

      return acc;
    },
    {} as Record<number, string>,
  );
}
