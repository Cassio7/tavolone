export type Shape = 'round' | 'rect';

export interface Menu {
  id: string;
  name: string;
  color: string;
}

export interface Person {
  id: string;
  name: string;
  menuId: string | null;
  /** Variante libera del menu (es. "Carne", "Vegano"); stringa vuota se nessuna. */
  variant: string;
}

/** Posizione e misure in centimetri; x/y è il centro del tavolo. */
export interface Table {
  id: string;
  name: string;
  shape: Shape;
  seats: number;
  x: number;
  y: number;
  rotation: number;
}

export interface State {
  menus: Menu[];
  people: Person[];
  tables: Table[];
  /** tableId -> personId per ogni sedia (null = libera). Lunghezza = table.seats. */
  seating: Record<string, (string | null)[]>;
}

export interface SeatRef {
  tableId: string;
  seat: number;
}

export type Selection = { tableId: string; seat?: number } | null;
