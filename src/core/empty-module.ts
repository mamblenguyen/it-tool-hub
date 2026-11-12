// Empty stand-in for Node built-ins that browser bundles must not include.
// The Piper (text-to-speech) wasm loader references `fs` only in a branch that runs under Node, never in the browser.
export {};
