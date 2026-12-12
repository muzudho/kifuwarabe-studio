import { parseStoneSgf } from '../shared/stone-sgf.js';
const parseRecord = source => parseStoneSgf(source, 'renju');

export const gameOptions = { format: 'SGF', parseRecord, emptyRecord: "(;GM[4]SZ[15])" };
