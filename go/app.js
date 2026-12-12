import { mountStudio } from '../shared/studio.js';
import { parseStoneSgf } from '../shared/stone-sgf.js';
const parseRecord = source => parseStoneSgf(source, 'go');

await mountStudio({ format: "SGF", parseRecord, emptyRecord: "(;GM[1]SZ[19])" });
