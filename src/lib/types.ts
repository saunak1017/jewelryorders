export type Preparer = { name: string; email: string; ext: string };

export type StoneBreakdownRow = {
  shape?: string;
  pcs?: string;
  cts?: string;
  needsReview?: boolean;
};

export type Item = {
  id: string;
  sourceType: "Rightclick" | "Bombay";
  styleNumber: string;
  priceRaw?: string;
  priceOut?: string;
  descriptionRaw: string;
  category?: string;
  metal?: string; // final display string
  color?: string;
  clarity?: string;
  totalWeight?: string; // "0.90 cts"
  stoneBreakdown: StoneBreakdownRow[];
  imageDataUrl?: string; // optional manual upload
  flags: string[];
};

export type DraftState = {
  sourceType: "Rightclick" | "Bombay";
  preparedFor: string;
  request: string;
  preparer: Preparer | null;
  items: Item[];
};
