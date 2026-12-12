import { parseChessPgn as parseRecord } from './records.js';

export const gameOptions = { format: 'PGN', parseRecord, emptyRecord: "*" };
