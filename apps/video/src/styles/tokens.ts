import { loadFont as loadInstrumentSerif } from "@remotion/google-fonts/InstrumentSerif";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { loadFont as loadJetBrainsMono } from "@remotion/google-fonts/JetBrainsMono";

const instrumentSerif = loadInstrumentSerif("normal", {
  weights: ["400"],
  subsets: ["latin"],
});

const instrumentSerifItalic = loadInstrumentSerif("italic", {
  weights: ["400"],
  subsets: ["latin"],
});

const inter = loadInter("normal", {
  weights: ["400", "500", "600"],
  subsets: ["latin"],
});

const jetBrainsMono = loadJetBrainsMono("normal", {
  weights: ["400", "500", "600"],
  subsets: ["latin"],
});

export const FONTS = {
  serif: `${instrumentSerif.fontFamily}, ${instrumentSerifItalic.fontFamily}, Georgia, serif`,
  sans: `${inter.fontFamily}, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`,
  mono: `${jetBrainsMono.fontFamily}, ui-monospace, SFMono-Regular, Menlo, monospace`,
} as const;

export const COLORS = {
  canvas: "#F7F5F0",
  surface: "#FFFFFF",
  linen: "#EFECE4",
  linenDeep: "#E6E1D6",
  ink: "#171614",
  inkSecondary: "#5E5A52",
  inkSubtle: "#8C877D",
  border: "rgba(23, 22, 20, 0.09)",
  borderStrong: "rgba(23, 22, 20, 0.16)",
  ribbon: "#D94E28",
  ribbonWash: "rgba(217, 78, 40, 0.09)",
  sage: "#1F7A4D",
  sageWash: "rgba(31, 122, 77, 0.10)",
  amber: "#B86B11",
  amberWash: "rgba(184, 107, 17, 0.11)",
  crimson: "#C0352B",
  crimsonWash: "rgba(192, 53, 43, 0.09)",
} as const;

export const SHADOWS = {
  window:
    "0 28px 70px rgba(23, 22, 20, 0.10), 0 8px 24px rgba(23, 22, 20, 0.05), 0 0 0 1px rgba(23, 22, 20, 0.08)",
  card: "0 18px 44px rgba(23, 22, 20, 0.08), 0 4px 12px rgba(23, 22, 20, 0.04), 0 0 0 1px rgba(23, 22, 20, 0.08)",
  toast: "0 14px 36px rgba(23, 22, 20, 0.16), 0 2px 8px rgba(23, 22, 20, 0.08)",
} as const;
