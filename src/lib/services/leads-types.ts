export interface ImportResult {
  created: number;
  duplicates: { row: number; name: string; reason: string }[];
  errors: { row: number; message: string }[];
  unknownHeaders: string[];
}
