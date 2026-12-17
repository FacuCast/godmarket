const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const soundsSource = fs.readFileSync(path.join(__dirname, '..', 'js', 'sounds.js'), 'utf8');

test('creates the audio context only after a trusted user gesture', () => {
  let audioContextCount = 0;
  const listeners = new Map();
  class AudioContext {
    constructor() {
      audioContextCount += 1;
      this.state = 'running';
      this.destination = {};
    }

    createGain() {
      return { gain: { value: 0 }, connect() {} };
    }

    createBiquadFilter() {
      return { frequency: { value: 0 }, Q: { value: 0 }, connect() {} };
    }
  }

  const window = {
    AudioContext,
    addEventListener: (name, callback) => listeners.set(name, callback),
    removeEventListener: name => listeners.delete(name)
  };
  const context = {
    window,
    document: { readyState: 'loading', addEventListener() {} },
    localStorage: { getItem: () => null, setItem() {} },
    console
  };
  vm.runInNewContext(soundsSource, context);

  window.gmSound('tap');
  listeners.get('pointerdown')({ isTrusted: false });
  assert.equal(audioContextCount, 0);

  listeners.get('pointerdown')({ isTrusted: true });
  assert.equal(audioContextCount, 1);
});
