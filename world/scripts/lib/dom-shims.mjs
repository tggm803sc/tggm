/**
 * Node lacks the two browser globals three's GLTFLoader reaches for when it
 * parses a GLB. Both are tiny, synchronous shims; import this module before
 * anything that reads a GLB outside a browser.
 */
if (typeof globalThis.self === 'undefined') globalThis.self = globalThis;

if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class FileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buffer) => {
        this.result = buffer;
        this.onloadend?.({ target: this });
        this.onload?.({ target: this });
      });
    }
  };
}
