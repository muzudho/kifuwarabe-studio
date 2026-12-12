import { mountStudio } from '../shared/studio.js';
import { parseCsa as parseRecord } from './records.js';
import { pieceStyle } from './piece-style.js';

await mountStudio({ format: "CSA", parseRecord, emptyRecord: "PI\n+\n", pieceStyle });
