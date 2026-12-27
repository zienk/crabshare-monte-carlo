import goldenUrl from '../../../fixtures/settlement-golden.json?url';
import { compareCases, type ParityFile } from './parity';

// Only an address is in the code; the 6 MB are read when the page asks. Null means they could not be read.
async function answer() {
  try {
    const response = await fetch(goldenUrl);
    if (!response.ok) return null;
    return compareCases((await response.json()) as ParityFile);
  } catch {
    return null;
  }
}

void answer().then((result) => self.postMessage(result));
