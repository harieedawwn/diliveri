// npm run patch:base  -> records sha1 of every source file as the "before" state.
import {snapshot, writeBase} from './lib.mjs';
const files = snapshot();
writeBase(files);
console.log(`.patch-base.json written (${Object.keys(files).length} files).`);
