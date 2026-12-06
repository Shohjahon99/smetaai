/** AI (yoki demo dvigatel) qaytaradigan smeta qoralamasi — narxlash va hisoblashdan OLDINGI holat. */
export interface DraftItem {
  section: string;
  name: string;
  unit: string;
  quantity: number;
  normCode: string | null;
  /** WORK | CABLE | EQUIPMENT — transport va pudratchi foizi uchun */
  kind?: "WORK" | "CABLE" | "EQUIPMENT";
  /** Me'yor topilmaganda AI taklif qilgan 1 birlik narxi (so'm). Past ishonch bilan belgilanadi. */
  estimatedUnitPrice: number | null;
  confidence: number;
  source: string;
  note: string;
  /** Hajm formulasi asosiy o'lchamlar nomlari bilan (formula.ts sintaksisi). Bo'lsa — hajm shundan hisoblanadi. */
  formula?: string;
  /**
   * Ish chizma/hujjatda ko'rsatilganmi (yoki foydalanuvchi tavsifida aniq so'ralganmi).
   * false — AI "odatda kerak bo'ladi" deb taklif qilgan ish: smeta jamiga kirmaydi, tavsiya sifatida ko'rsatiladi.
   */
  fromDocs?: boolean;
  /**
   * Chizmada bor, lekin loyihaning boshqa bo'limi smetasida hisoblanadi (bosh rejadagi ishlar → obodonlashtirish,
   * past tokli tizimlar → elektr ...). Bo'sh emas — smeta jamiga kirmaydi, farazda ro'yxat sifatida ko'rsatiladi.
   */
  otherSection?: string;
}

/** Hajmlar hisobi: chizmadan olingan asosiy o'lcham (perimetr, balandlik, qavatlar soni ...). */
export interface DraftVar {
  name: string;
  /** son yoki boshqa o'lchamlardan ifoda */
  value: string;
  unit: string;
  description: string;
  source: string;
}

export interface DraftAssumption {
  text: string;
  severity: "INFO" | "CHECK" | "RISK";
}

/** AI taklif qilgan ish sharoiti koeffitsiyenti (SRN 4.02.00-25 3/5-ilova kodi). Avtomatik qo'llanmaydi. */
export interface DraftCondition {
  code: string;
  reason: string;
}

export interface Draft {
  summary: string;
  condition?: DraftCondition;
  variables?: DraftVar[];
  items: DraftItem[];
  assumptions: DraftAssumption[];
}

export interface ProjectInput {
  name: string;
  mode: "BROKER" | "PRO";
  objectType: string;
  workType: string;
  regionName: string;
  description: string;
  area: number | null;
}
