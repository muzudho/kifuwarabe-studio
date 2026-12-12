import { parseCsa as parseRecord } from './records.js';
import { pieceStyle } from './piece-style.js';

export const gameOptions = { format: 'CSA', parseRecord, emptyRecord: "PI\n+\n", pieceStyle };
