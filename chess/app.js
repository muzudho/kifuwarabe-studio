import { mountStudio } from '../shared/studio.js';
import { parseChessPgn as parseRecord } from './records.js';

await mountStudio({ format: "PGN", parseRecord, emptyRecord: "*" });
