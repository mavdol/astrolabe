import { ASTROLABE } from "./astrolabe.js";
import type { Theme } from "./theme.js";

/**
 * A light report, as printed: warm paper and dark ink, an ink blue for the first candidate, labels as
 * written rather than in capitals, on the page and in the charts, images and card, each chapter's heading above its chart, square corners, fine marks
 * without halos, no ruler and nothing moving. The faces and the type sizes are astrolabe's.
 */
export const PAPER: Theme = {
  ...ASTROLABE,
  name: "paper",
  mode: "light",
  colours: {
    light: {
      background: "#fbf9f4",
      ink: "#1b1a17",
      secondary: "#57544c",
      quiet: "#807c72",
      rule: "#e7e2d6",
      ruleStrong: "#cfc8b8",
      band: "#f1ede3",
      surface: "#f4f0e7",
      inkOnFill: "#ffffff",
      good: "#1e6b46",
      bad: "#a8442a",
      series: ["#1d4f7a", "#5b574e", "#77736a", "#8a8579"],
    },
    dark: {
      background: "#171612",
      ink: "#f0ede6",
      secondary: "#a29d92",
      quiet: "#75716a",
      rule: "#24221d",
      ruleStrong: "#36332c",
      band: "#1f1d19",
      surface: "#1c1a16",
      inkOnFill: "#171612",
      good: "#8fd6ae",
      bad: "#f0a582",
      series: ["#9cc4e8", "#b8b3a8", "#918c82", "#77736a"],
    },
  },
  text: {
    ...ASTROLABE.text,
    plot: { ...ASTROLABE.text.plot, caption: { ...ASTROLABE.text.plot.caption, tracking: 0 } },
    chartImage: { ...ASTROLABE.text.chartImage, subtitle: { ...ASTROLABE.text.chartImage.subtitle, tracking: 0 } },
    card: {
      ...ASTROLABE.text.card,
      eyebrow: { ...ASTROLABE.text.card.eyebrow, tracking: 0 },
      label: { ...ASTROLABE.text.card.label, tracking: 0 },
      chip: { ...ASTROLABE.text.card.chip, tracking: 0 },
    },
    page: {
      ...ASTROLABE.text.page,
      labels: { capitals: false, tracking: { label: 0, column: 0, tag: 0, rail: 0 } },
      title: { smallest: 32, largest: 46, fluid: 3.8, lineHeight: 1.1, tracking: -0.025 },
      heading: { smallest: 24, largest: 24, lineHeight: 1.22, tracking: -0.015 },
    },
  },
  page: { ...ASTROLABE.page, chapterHead: "above", ruler: false, spacing: 0.85, radius: { mark: 0, control: 2 } },
  marks: { markerRadius: 4, intervalStroke: 1.5, halo: { radius: 0, opacity: 0 } },
  motion: { ...ASTROLABE.motion, enabled: false },
};
