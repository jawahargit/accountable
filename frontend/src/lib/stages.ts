// Stage names, order, colors and text shades (concern 2 in the spec).
export type Stage = "new" | "qualified" | "proposal" | "negotiation" | "won" | "lost";

export interface StageInfo {
  key: Stage;
  name: string;
  probability: number;
  color: string; // large fills and chart marks
  text: string; // small text and the probability ring
  header: string; // the column header block on the board
  headerInk: string;
  tint: string; // badge background
}

export const STAGES: StageInfo[] = [
  {
    key: "new",
    name: "New",
    probability: 10,
    color: "#06D6A0",
    text: "#047E5E",
    header: "#06D6A0",
    headerInk: "#073B4C",
    tint: "rgba(6, 214, 160, 0.15)",
  },
  {
    key: "qualified",
    name: "Qualified",
    probability: 20,
    color: "#FFC145",
    text: "#956300",
    header: "#FFC145",
    headerInk: "#073B4C",
    tint: "rgba(255, 193, 69, 0.2)",
  },
  {
    key: "proposal",
    name: "Proposal",
    probability: 40,
    color: "#F78C6B",
    text: "#CD390B",
    header: "#F78C6B",
    headerInk: "#073B4C",
    tint: "rgba(247, 140, 107, 0.18)",
  },
  {
    key: "negotiation",
    name: "Negotiation",
    probability: 60,
    color: "#118AB2",
    text: "#0F789B",
    header: "#0F789B",
    headerInk: "#FFFFFF",
    tint: "rgba(17, 138, 178, 0.13)",
  },
  {
    key: "won",
    name: "Won",
    probability: 100,
    color: "#073B4C",
    text: "#073B4C",
    header: "#073B4C",
    headerInk: "#FFFFFF",
    tint: "rgba(7, 59, 76, 0.1)",
  },
  {
    key: "lost",
    name: "Lost",
    probability: 0,
    color: "#A3B4BA",
    text: "#52707C",
    header: "#A3B4BA",
    headerInk: "#073B4C",
    tint: "rgba(163, 180, 186, 0.25)",
  },
];

export const OPEN_STAGES: Stage[] = ["new", "qualified", "proposal", "negotiation"];
export const STAGE_BY_KEY = Object.fromEntries(STAGES.map((s) => [s.key, s])) as Record<Stage, StageInfo>;

export const isOpen = (stage: Stage): boolean => OPEN_STAGES.includes(stage);
export const stageName = (stage: Stage): string => STAGE_BY_KEY[stage].name;
