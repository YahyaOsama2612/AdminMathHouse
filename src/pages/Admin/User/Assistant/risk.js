/* Risk zone shared bits: priorities (high → low) and reasons. */
export const PRIORITY = {
  high: { label: "High", tone: "red", rank: 0, cls: "bg-red-100 text-red-700" },
  medium: { label: "Medium", tone: "amber", rank: 1, cls: "bg-amber-100 text-amber-700" },
  low: { label: "Low", tone: "blue", rank: 2, cls: "bg-blue-100 text-blue-700" },
};
export const PRIORITIES = ["high", "medium", "low"];
export const REASON = {
  parents: "Parents talkative / aggressive",
  low_balance: "Live sessions running out",
};
