import { parseStoneSgf } from '../shared/stone-sgf.js';
const parseRecord = source => parseStoneSgf(source, 'go');

export const gameOptions = { format: 'SGF', parseRecord, emptyRecord: "(;GM[1]SZ[19])" };
