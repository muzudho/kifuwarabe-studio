import { mountStudio } from '../shared/studio.js';
import { parseStoneSgf } from '../shared/stone-sgf.js';
const parseRecord = source => parseStoneSgf(source, 'renju');

await mountStudio({ format: "SGF", parseRecord, emptyRecord: "(;GM[4]SZ[15])" });
